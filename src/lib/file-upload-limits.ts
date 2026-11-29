const mib = 1024 * 1024;

export const SINGLE_UPLOAD_LIMIT = 50 * mib;
export const FILE_UPLOAD_LIMIT = 500 * mib;
export const FILE_UPLOAD_PART = 8 * mib;

export function fileUploadPartSize(size: number, part: number) {
  return Math.max(0, Math.min(FILE_UPLOAD_PART, size - (part - 1) * FILE_UPLOAD_PART));
}
