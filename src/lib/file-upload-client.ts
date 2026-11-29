import { FILE_UPLOAD_PART } from "./file-upload-limits";
import type { UploadedPart } from "./storage";

const endpoint = "/api/files/multipart";
export type PendingFileUpload = { ticket: string; parts: UploadedPart[] };

export class FileUploadError extends Error {
  constructor(readonly status: number) {
    super("File upload failed");
  }
}

async function uploadRequest(
  url: string,
  options: RequestInit,
  attempts = 1,
) {
  for (let attempt = 1; ; attempt++) {
    options.signal?.throwIfAborted();
    try {
      const response = await fetch(url, options);
      if (response.ok) return response;
      if (attempt === attempts || (response.status < 500 && response.status !== 408)) {
        throw new FileUploadError(response.status);
      }
      await response.body?.cancel().catch(() => {});
    } catch (error) {
      if (error instanceof FileUploadError || options.signal?.aborted || attempt === attempts) throw error;
    }
    await new Promise(resolve => setTimeout(resolve, attempt * 350));
  }
}

export async function sendLargeFile(
  file: File,
  password: string,
  description: string,
  signal: AbortSignal,
  progress: (bytes: number) => void,
): Promise<PendingFileUpload> {
  const start = await uploadRequest(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password, name: file.name, type: file.type, description, size: file.size }),
    signal,
  });
  const { ticket, partSize } = await start.json() as { ticket?: string; partSize?: number };
  if (!ticket || partSize !== FILE_UPLOAD_PART) throw new Error("The file upload could not be started.");
  const headers = { Authorization: "Bearer " + ticket };
  const parts: UploadedPart[] = [];
  try {
    for (let offset = 0; offset < file.size; offset += partSize) {
      const ending = Math.min(offset + partSize, file.size);
      const partNumber = parts.length + 1;
      const response = await uploadRequest(endpoint + "?part=" + partNumber, {
        method: "PUT",
        headers,
        body: file.slice(offset, ending),
        signal,
      }, 3);
      const part = await response.json() as UploadedPart;
      if (part.partNumber !== partNumber || typeof part.etag !== "string") throw new Error("Invalid uploaded part.");
      parts.push(part);
      progress(ending);
    }
    signal.throwIfAborted();
    return { ticket, parts };
  } catch (error) {
    // Use a separate signal because this is also called after the upload is cancelled.
    await fetch(endpoint, { method: "DELETE", headers, signal: AbortSignal.timeout(4000) }).catch(() => {});
    throw error;
  }
}

export async function finishLargeFile<T>(upload: PendingFileUpload) {
  const response = await uploadRequest(endpoint, {
    method: "PATCH",
    headers: { Authorization: "Bearer " + upload.ticket, "Content-Type": "application/json" },
    body: JSON.stringify({ parts: upload.parts }),
  }, 3);
  return await response.json() as { file?: T };
}
