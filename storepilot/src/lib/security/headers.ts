/**
 * Hostname normalization, multi-tenant route classification, and API allowlisting.
 * Pure functions so both Edge middleware and unit tests share exact behavior.
 */

export type RouteTarget =
  | { kind: "marketing" }
  | { kind: "app" }
  | { kind: "admin" }
  | { kind: "storefront"; tenantKey: string };

const STOREFRONT_ALLOWED_API_PREFIXES = ["/api/health"];
const ADMIN_ALLOWED_PATH_PREFIXES = [
  "/admin",
  "/login",
  "/forgot-password",
  "/reset-password",
  "/auth/callback",
  "/api/health",
];

export function normalizeHostname(rawHost: string | null | undefined): string {
  if (!rawHost) return "";
  return (
    rawHost
      .trim()
      .toLowerCase()
      .replace(/:\d+$/, "")
      .replace(/\.$/, "") ?? ""
  );
}

export function normalizeRootDomain(rawRoot: string | null | undefined): string {
  return normalizeHostname(rawRoot || "localhost");
}

export function isSingleHostEnvironment(rawHost: string | null | undefined): boolean {
  const host = normalizeHostname(rawHost);
  return host === "localhost" || host === "127.0.0.1" || host.endsWith(".vercel.app");
}

export function classifyHost(rawHost: string | null | undefined, rawRootDomain: string): RouteTarget {
  const host = normalizeHostname(rawHost);
  const root = normalizeRootDomain(rawRootDomain);

  if (!host || host.includes(",")) return { kind: "marketing" };

  // Local development & Vercel preview deployments serve all routes on one host.
  if (isSingleHostEnvironment(host)) {
    return { kind: "app" };
  }

  if (host === root || host === `www.${root}`) {
    return { kind: "marketing" };
  }

  if (host === `app.${root}`) {
    return { kind: "app" };
  }

  if (host === `admin.${root}`) {
    return { kind: "admin" };
  }

  // Merchant free subdomain: {slug}.storepilot.com
  const suffix = `.${root}`;
  if (host.endsWith(suffix)) {
    const label = host.slice(0, -suffix.length);
    if (!label || label.includes(".")) {
      return { kind: "marketing" };
    }
    return { kind: "storefront", tenantKey: label };
  }

  // Custom BYO domain: e.g. amandaboutique.com
  return { kind: "storefront", tenantKey: host };
}

export function isStorefrontApiPathAllowed(pathname: string): boolean {
  return STOREFRONT_ALLOWED_API_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function isAdminHostPathAllowed(pathname: string): boolean {
  if (pathname === "/") return true;
  return ADMIN_ALLOWED_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function isInternalSitesPath(pathname: string): boolean {
  return pathname === "/sites" || pathname.startsWith("/sites/");
}

export function isAdminPath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

/**
 * Strips any client-supplied internal x-storepilot-* headers to stop spoofing.
 */
export function stripInternalHeaders(source: Headers): Headers {
  const clean = new Headers(source);
  for (const key of Array.from(clean.keys())) {
    if (key.toLowerCase().startsWith("x-storepilot-")) {
      clean.delete(key);
    }
  }
  return clean;
}
