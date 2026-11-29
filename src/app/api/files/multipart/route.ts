import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { files } from "@/db/schema";
import { allowAdminLogin, isSameOrigin, passwordsMatch, PRIVATE_HEADERS } from "@/lib/admin-auth";
import { FILE_UPLOAD_LIMIT, FILE_UPLOAD_PART, fileUploadPartSize } from "@/lib/file-upload-limits";
import { readUploadTicket, signUploadTicket } from "@/lib/file-upload-ticket";
import { newPublicFileKey, publicFileMetadata } from "@/lib/public-file-metadata";
import { readBoundedBytes, readBoundedJson } from "@/lib/request-body";
import { getMultipartUploads, type UploadedPart } from "@/lib/storage";

function error(status: number, message: string, headers: HeadersInit = PRIVATE_HEADERS) {
  return Response.json({ error: message }, { status, headers });
}

function bodyError(status: number) {
  return error(status, status === 413 ? "Request too large" : "Invalid upload request");
}

// Authenticate and reserve a file ID before touching storage. Nothing appears in
// Downloads until the completed R2 object and its record have both been saved.
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return error(403, "Forbidden");
  try {
    if (!await allowAdminLogin(request)) {
      return error(429, "Too many password attempts. Try again in a minute.", { ...PRIVATE_HEADERS, "Retry-After": "60" });
    }
    const result = await readBoundedJson(request, 12 * 1024);
    if (!result.ok) return bodyError(result.status);
    if (!result.value || typeof result.value !== "object") return error(400, "Invalid upload request");
    const { password, name, type, description, size } = result.value as Record<string, unknown>;
    if (!await passwordsMatch(typeof password === "string" ? password : "", process.env.UPLOAD_PASSWORD ?? "")) {
      return error(401, "Wrong password");
    }
    if (typeof size !== "number" || !Number.isSafeInteger(size) || size <= 0) return error(400, "Invalid file size");
    if (size > FILE_UPLOAD_LIMIT) return error(413, "File too large (max 500 MB)");
    const metadata = publicFileMetadata(name, type ?? "", description ?? "");
    if (!metadata) return error(400, "Invalid filename, file type, or description");

    const { rows } = await getDb().execute(sql<{ id: number }>`select nextval(pg_get_serial_sequence('files','id')::regclass)::integer as id`);
    const fileId = Number(rows[0]?.id);
    if (!Number.isSafeInteger(fileId) || fileId <= 0) throw new Error("Could not reserve a file ID.");
    const key = newPublicFileKey(metadata.originalName);
    const bucket = await getMultipartUploads();
    const upload = await bucket.createMultipartUpload(key, { httpMetadata: { contentType: metadata.mimeType } });
    try {
      const ticket = await signUploadTicket({ ...metadata, fileId, key, uploadId: upload.uploadId, size });
      return Response.json({ ticket, partSize: FILE_UPLOAD_PART }, { headers: PRIVATE_HEADERS });
    } catch (failure) {
      await upload.abort().catch(() => {});
      throw failure;
    }
  } catch {
    console.error("Could not start a multipart file upload.");
    return error(500, "Upload could not be started");
  }
}

export async function PUT(request: Request) {
  if (!isSameOrigin(request)) return error(403, "Forbidden");
  try {
    const ticket = await readUploadTicket(request.headers.get("authorization"));
    if (!ticket) return error(403, "Upload session is invalid or expired");
    const part = Number(new URL(request.url).searchParams.get("part"));
    if (!Number.isSafeInteger(part) || part < 1 || part > Math.ceil(ticket.size / FILE_UPLOAD_PART)) {
      return error(400, "Invalid part number");
    }
    const expected = fileUploadPartSize(ticket.size, part);
    const body = await readBoundedBytes(request, expected);
    if (!body.ok) return bodyError(body.status);
    if (body.value.byteLength !== expected) return error(400, "Incorrect part size");
    const bucket = await getMultipartUploads();
    const uploaded = await bucket.resumeMultipartUpload(ticket.key, ticket.uploadId).uploadPart(part, body.value);
    return Response.json(uploaded, { headers: PRIVATE_HEADERS });
  } catch {
    console.error("Could not store a multipart file chunk.");
    return error(500, "File part could not be uploaded");
  }
}

function readParts(value: unknown, expectedCount: number): UploadedPart[] | null {
  if (!value || typeof value !== "object" || !("parts" in value) || !Array.isArray(value.parts) ||
      value.parts.length !== expectedCount) return null;
  const parts: UploadedPart[] = [];
  for (const [index, part] of value.parts.entries()) {
    if (!part || typeof part !== "object" || part.partNumber !== index + 1 ||
        typeof part.etag !== "string" || !/^[\x21-\x7e]{1,512}$/.test(part.etag)) return null;
    parts.push({ partNumber: part.partNumber, etag: part.etag });
  }
  return parts;
}

export async function PATCH(request: Request) {
  if (!isSameOrigin(request)) return error(403, "Forbidden");
  try {
    const ticket = await readUploadTicket(request.headers.get("authorization"));
    if (!ticket) return error(403, "Upload session is invalid or expired");
    const body = await readBoundedJson(request, 48 * 1024);
    if (!body.ok) return bodyError(body.status);
    const parts = readParts(body.value, Math.ceil(ticket.size / FILE_UPLOAD_PART));
    if (!parts) return error(400, "Upload parts are missing or invalid");

    const bucket = await getMultipartUploads();
    let object: { size: number } | null = await bucket.head(ticket.key);
    if (!object) {
      try {
        object = await bucket.resumeMultipartUpload(ticket.key, ticket.uploadId).complete(parts);
      } catch (failure) {
        // A concurrent retry can complete the R2 upload before this request.
        object = await bucket.head(ticket.key);
        if (!object) throw failure;
      }
    }
    if (object.size !== ticket.size) return error(409, "The completed file has the wrong size");

    const db = getDb();
    const [inserted] = await db.insert(files).values({
      id: ticket.fileId,
      name: ticket.key,
      originalName: ticket.originalName,
      mimeType: ticket.mimeType,
      description: ticket.description,
      size: ticket.size,
    }).onConflictDoNothing({ target: files.id }).returning();
    const file = inserted ?? (await db.select().from(files).where(eq(files.id, ticket.fileId)).limit(1))[0];
    if (!file || file.name !== ticket.key) return error(409, "The file record could not be matched");
    return Response.json({ ok: true, file }, { headers: PRIVATE_HEADERS });
  } catch {
    console.error("Could not complete a multipart file upload.");
    // The completed object can be published on a retry with the same ticket.
    return error(500, "Upload could not be finished");
  }
}

export async function DELETE(request: Request) {
  if (!isSameOrigin(request)) return error(403, "Forbidden");
  try {
    const ticket = await readUploadTicket(request.headers.get("authorization"));
    if (!ticket) return error(403, "Upload session is invalid or expired");
    const bucket = await getMultipartUploads();
    try {
      await bucket.resumeMultipartUpload(ticket.key, ticket.uploadId).abort();
    } catch (failure) {
      if (!await bucket.head(ticket.key)) throw failure;
    }
    return new Response(null, { status: 204, headers: PRIVATE_HEADERS });
  } catch {
    console.error("Could not cancel a multipart file upload.");
    return error(500, "Upload could not be cancelled");
  }
}
