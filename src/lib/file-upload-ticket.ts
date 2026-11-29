import { FILE_UPLOAD_LIMIT } from "./file-upload-limits";
import { publicFileMetadata } from "./public-file-metadata";

const lifetime = 12 * 60 * 60 * 1000;
const encoder = new TextEncoder();

export type UploadTicket = {
  fileId: number;
  key: string;
  uploadId: string;
  size: number;
  originalName: string;
  mimeType: string;
  description: string | null;
  expires: number;
};

async function signingKey() {
  const secret = process.env.ADMIN_SESSION_SECRET || "";
  const password = process.env.UPLOAD_PASSWORD || "";
  if (secret.length < 32 || !password) throw new Error("The upload signing secret is missing.");
  return crypto.subtle.importKey(
    "raw", encoder.encode(JSON.stringify(["files-multipart-v1", secret, password])),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"],
  );
}

function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decode(value: string) {
  return Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
}

export async function signUploadTicket(fields: Omit<UploadTicket, "expires">) {
  const data = encode(encoder.encode(JSON.stringify({ ...fields, expires: Date.now() + lifetime })));
  const signature = await crypto.subtle.sign("HMAC", await signingKey(), encoder.encode(data));
  return data + "." + encode(new Uint8Array(signature));
}

function isTicket(value: unknown): value is UploadTicket {
  if (!value || typeof value !== "object") return false;
  const ticket = value as Partial<UploadTicket>;
  return typeof ticket.fileId === "number" && Number.isSafeInteger(ticket.fileId) && ticket.fileId > 0 &&
    typeof ticket.key === "string" && /^[a-f0-9-]{36}-[\w.-]{1,218}$/.test(ticket.key) &&
    typeof ticket.uploadId === "string" && ticket.uploadId.length > 0 && ticket.uploadId.length <= 1024 &&
    typeof ticket.size === "number" && Number.isSafeInteger(ticket.size) && ticket.size > 0 && ticket.size <= FILE_UPLOAD_LIMIT &&
    typeof ticket.expires === "number" && Number.isSafeInteger(ticket.expires) && ticket.expires > Date.now() &&
    (ticket.description === null || typeof ticket.description === "string") &&
    Boolean(publicFileMetadata(ticket.originalName, ticket.mimeType, ticket.description ?? ""));
}

export async function readUploadTicket(authorization: string | null) {
  if (!authorization || authorization.length > 6500 || !authorization.startsWith("Bearer ")) return null;
  const match = /^([\w-]+)\.([\w-]{43})$/.exec(authorization.slice(7));
  if (!match) return null;
  const [, data, sig] = match;
  const key = await signingKey();
  try {
    if (!await crypto.subtle.verify("HMAC", key, decode(sig), encoder.encode(data))) return null;
    const ticket: unknown = JSON.parse(new TextDecoder().decode(decode(data)));
    return isTicket(ticket) ? ticket : null;
  } catch {
    return null;
  }
}
