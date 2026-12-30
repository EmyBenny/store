import { NextResponse, type NextRequest } from "next/server";
import { getRootDomain } from "@/config/env";
import {
  classifyHost,
  isAdminHostPathAllowed,
  isAdminPath,
  isInternalSitesPath,
  isSingleHostEnvironment,
  isStorefrontApiPathAllowed,
  stripInternalHeaders,
} from "@/lib/security/headers";
import { refreshSupabaseSession } from "@/lib/supabase/middleware";

const PROTECTED_DASHBOARD_PREFIXES = ["/dashboard", "/onboarding"];
const AUTH_ENTRY_PATHS = ["/login", "/register", "/forgot-password"];

/**
 * Copies rotated Supabase Auth cookies onto redirect responses so refreshed
 * tokens are never dropped during middleware redirects (F8).
 */
function redirectWithCookies(url: URL, sourceResponse: NextResponse): NextResponse {
  const redirectRes = NextResponse.redirect(url);
  for (const cookie of sourceResponse.cookies.getAll()) {
    redirectRes.cookies.set(cookie);
  }
  return redirectRes;
}

function notFoundResponse(): NextResponse {
  return new NextResponse("Not Found", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const rawHost = request.headers.get("host");
  const singleHost = isSingleHostEnvironment(rawHost);

  // Strip any client-supplied internal x-storepilot-* headers immediately.
  const requestHeaders = stripInternalHeaders(request.headers);
  const route = classifyHost(rawHost, getRootDomain());

  // 1. Public merchant storefront host (*.storepilot.com or custom BYO domain)
  if (route.kind === "storefront") {
    if (pathname.startsWith("/api/")) {
      if (!isStorefrontApiPathAllowed(pathname)) {
        return notFoundResponse();
      }
      return NextResponse.next({ request: { headers: requestHeaders } });
    }
    // Block direct access to internal platform routes on merchant hostnames.
    if (isInternalSitesPath(pathname) || isAdminPath(pathname) || pathname.startsWith("/dashboard")) {
      return notFoundResponse();
    }
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = `/sites/${encodeURIComponent(route.tenantKey)}${pathname === "/" ? "" : pathname}`;
    requestHeaders.set("x-storepilot-host-kind", "storefront");
    requestHeaders.set("x-storepilot-tenant-key", route.tenantKey);
    return NextResponse.rewrite(rewriteUrl, {
      request: { headers: requestHeaders },
    });
  }

  // 2. Block direct browsing to internal /sites/* path on non-storefront hosts (except single-host dev/preview).
  if (isInternalSitesPath(pathname) && !singleHost) {
    return notFoundResponse();
  }

  // 3. Enforce strict hostname separation in multi-host production deployments (F5).
  if (!singleHost) {
    if (route.kind === "admin" && !isAdminHostPathAllowed(pathname)) {
      return notFoundResponse();
    }
    if (route.kind !== "admin" && isAdminPath(pathname)) {
      return notFoundResponse();
    }
  }

  requestHeaders.set("x-storepilot-host-kind", route.kind);

  // 4. Refresh Supabase Auth session & obtain server-verified user.
  const { response, user } = await refreshSupabaseSession(request, requestHeaders);

  // 5. Enforce authentication on protected merchant routes.
  const isDashboardRoute = PROTECTED_DASHBOARD_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (isDashboardRoute && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = `?next=${encodeURIComponent(`${pathname}${search}`)}`;
    return redirectWithCookies(loginUrl, response);
  }

  // 6. Enforce authentication on admin routes (role + MFA aal2 verified server-side).
  if (isAdminPath(pathname) && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = `?next=${encodeURIComponent(`${pathname}${search}`)}`;
    return redirectWithCookies(loginUrl, response);
  }

  // 7. Redirect signed-in users away from auth entry pages.
  const isAuthEntry = AUTH_ENTRY_PATHS.some((p) => pathname === p);
  if (isAuthEntry && user) {
    const targetUrl = request.nextUrl.clone();
    targetUrl.pathname = route.kind === "admin" ? "/admin" : "/dashboard";
    targetUrl.search = "";
    return redirectWithCookies(targetUrl, response);
  }

  // 8. On dedicated admin subdomain root, send directly to /admin.
  if (route.kind === "admin" && pathname === "/") {
    const adminUrl = request.nextUrl.clone();
    adminUrl.pathname = "/admin";
    return redirectWithCookies(adminUrl, response);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico)$).*)",
  ],
};
