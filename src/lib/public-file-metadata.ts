export function publicFileMetadata(name: unknown, type: unknown, description: unknown) {
  if (typeof name !== "string" || !name || Array.from(name).length > 255 ||
      /[\u0000-\u001f\u007f]/.test(name) || !name.isWellFormed()) return null;
  if (typeof type !== "string" || type.length > 120 || /[^\x20-\x7e]/.test(type)) return null;
  if (typeof description !== "string" || description.length > 500 ||
      description.includes("\u0000") || !description.isWellFormed()) return null;
  return {
    originalName: name,
    mimeType: type || "application/octet-stream",
    description: description || null,
  };
}

export function newPublicFileKey(name: string) {
  const safeBase = name.replace(/[^\w.\-]+/g, "_").replace(/^\.+/, "_").slice(0, 218);
  return crypto.randomUUID() + "-" + safeBase;
}
