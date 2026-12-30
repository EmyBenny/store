/**
 * Validates redirect targets to prevent open-redirect vulnerabilities.
 * Only same-origin relative paths starting with a single "/" are permitted.
 */
export function sanitizeNextPath(input: string | null | undefined, fallback = "/dashboard"): string {
  if (!input || typeof input !== "string") return fallback;
  const trimmed = input.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback;
  if (trimmed.includes("\n") || trimmed.includes("\r") || trimmed.includes("\0")) return fallback;
  try {
    const testUrl = new URL(trimmed, "http://internal.local");
    if (testUrl.origin !== "http://internal.local") return fallback;
    return `${testUrl.pathname}${testUrl.search}${testUrl.hash}`;
  } catch {
    return fallback;
  }
}
