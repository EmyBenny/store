import { cookies } from "next/headers";
import type { TenantSummary } from "@/types/database";

export const ACTIVE_TENANT_COOKIE = "storepilot_active_tenant";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Resolves the active business strictly from server-verified active memberships.
 * A cookie value is treated purely as a preference hint — never as authorization.
 */
export function resolveActiveTenant(
  memberships: readonly TenantSummary[],
  requestedTenantId?: string | null,
): TenantSummary | null {
  if (memberships.length === 0) return null;
  if (requestedTenantId && UUID_REGEX.test(requestedTenantId)) {
    const matched = memberships.find((m) => m.id === requestedTenantId);
    if (matched) return matched;
  }
  return memberships[0] ?? null;
}

export async function readActiveTenantCookie(): Promise<string | null> {
  try {
    const store = await cookies();
    const raw = store.get(ACTIVE_TENANT_COOKIE)?.value ?? null;
    if (!raw || !UUID_REGEX.test(raw)) return null;
    return raw;
  } catch {
    return null;
  }
}

export async function writeActiveTenantCookie(tenantId: string): Promise<void> {
  if (!UUID_REGEX.test(tenantId)) {
    throw new Error("Invalid tenant identifier for active workspace cookie.");
  }
  const store = await cookies();
  store.set(ACTIVE_TENANT_COOKIE, tenantId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}
