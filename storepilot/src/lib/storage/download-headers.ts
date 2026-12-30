/**
 * Safe response headers and filename sanitization for private digital-file downloads (F6).
 * Phase 2 signed-URL download routes MUST apply these headers so uploaded files
 * can never execute inline in the browser.
 */

export function sanitizeDownloadFilename(rawName: string): string {
  const base = rawName.split(/[/\\]/).pop() ?? "download";
  const cleaned = base
    .replace(/[\r\n"]/g, "")
    .replace(/[^a-zA-Z0-9._\- ()]/g, "_")
    .trim();
  return cleaned.length > 0 ? cleaned.slice(0, 120) : "download";
}

export function buildSafeDownloadHeaders(fileName: string, contentType?: string): Record<string, string> {
  const safeName = sanitizeDownloadFilename(fileName);
  return {
    "Content-Disposition": `attachment; filename="${safeName}"`,
    "Content-Type": contentType || "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, no-store, max-age=0",
  };
}
