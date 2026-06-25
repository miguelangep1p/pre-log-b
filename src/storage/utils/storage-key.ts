export function sanitizeFilename(filename: string): string {
  const base = filename.split(/[/\\]/).pop() ?? 'upload';
  const sanitized = base.replace(/[^a-zA-Z0-9._-]/g, '_');
  return sanitized.length > 0 ? sanitized : 'upload';
}

export function buildUploadStorageKey(uploadId: string, filename: string): string {
  return `uploads/${uploadId}/${sanitizeFilename(filename)}`;
}
