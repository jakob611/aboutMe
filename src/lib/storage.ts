import { getCloudflareContext } from "@opennextjs/cloudflare";

export interface UploadBucket {
  put(key: string, value: ArrayBuffer | string, options?: {
    httpMetadata?: { contentType?: string; cacheControl?: string };
    onlyIf?: Headers;
  }): Promise<{ etag: string } | null>;
  head(key: string): Promise<{
    size: number;
    uploaded: Date;
    httpMetadata?: { contentType?: string };
  } | null>;
  get(key: string): Promise<{
    body: ReadableStream<Uint8Array>;
    size: number;
    etag: string;
    httpMetadata?: { contentType?: string };
  } | null>;
  delete(key: string): Promise<void>;
}

export type UploadedPart = { partNumber: number; etag: string };

interface MultipartUpload {
  uploadId: string;
  uploadPart(partNumber: number, body: ArrayBuffer): Promise<UploadedPart>;
  complete(parts: UploadedPart[]): Promise<{ size: number }>;
  abort(): Promise<void>;
}

interface MultipartBucket extends UploadBucket {
  createMultipartUpload(key: string, options: {
    httpMetadata: { contentType: string };
  }): Promise<MultipartUpload>;
  resumeMultipartUpload(key: string, uploadId: string): MultipartUpload;
}

export async function getUploads() {
  const { env } = await getCloudflareContext({ async: true });
  const bucket = (env as typeof env & { UPLOADS?: UploadBucket }).UPLOADS;
  if (!bucket) throw new Error("Bind the aboutme-uploads R2 bucket as UPLOADS.");
  return bucket;
}

function supportsMultipart(bucket: UploadBucket): bucket is MultipartBucket {
  return "createMultipartUpload" in bucket && typeof bucket.createMultipartUpload === "function"
    && "resumeMultipartUpload" in bucket && typeof bucket.resumeMultipartUpload === "function";
}

export async function getMultipartUploads() {
  const bucket = await getUploads();
  if (!supportsMultipart(bucket)) throw new Error("The uploads binding does not support multipart uploads.");
  return bucket;
}
