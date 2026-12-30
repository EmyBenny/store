import "server-only";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/config/env";
import { readActiveTenantCookie, resolveActiveTenant } from "@/lib/security/active-tenant";
import { isAllowedPlatformAdminRole } from "@/lib/security/rbac";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AuthenticatedContext } from "@/types/auth";
import type {
  BusinessAddress,
  PlatformAdminRole,
  TenantPreferences,
  TenantRole,
  TenantSummary,
  UserProfile,
} from "@/types/database";

interface RawMembershipRow {
  tenant_id: string;
  role: TenantRole;
  tenants: {
    id: string;
    business_name: string;
    slug: string;
    description: string | null;
    category: string | null;
    logo_path: string | null;
    support_email: string | null;
    contact_phone: string | null;
    address_json: BusinessAddress | null;
    timezone: string | null;
    preferences_json: TenantPreferences | null;
    country_code: string;
    base_currency: string;
    lifecycle_status: TenantSummary["lifecycle_status"];
    stores: Array<{
      id: string;
      name: string;
      subdomain: string;
      is_live: boolean;
      contact_email: string | null;
      contact_phone: string | null;
      domains: Array<{
        hostname: string;
        is_primary: boolean;
      }> | null;
    }> | null;
  } | null;
}

/**
 * Loads the server-verified authenticated user context using getUser() (never getSession()).
 * Active business selection cookie is strictly validated against active tenant_memberships.
 */
export async function getAuthenticatedContext(): Promise<AuthenticatedContext | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return null;
  }

  const [profileRes, membershipsRes, adminRes, aalRes, notificationsRes, preferredTenantId] =
    await Promise.all([
      supabase
        .from("user_profiles")
        .select("id, full_name, phone, avatar_path, preferred_locale, created_at, updated_at")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("tenant_memberships")
        .select(
          `
          tenant_id,
          role,
          tenants (
            id,
            business_name,
            slug,
            description,
            category,
            logo_path,
            support_email,
            contact_phone,
            address_json,
            timezone,
            preferences_json,
            country_code,
            base_currency,
            lifecycle_status,
            stores (
              id,
              name,
              subdomain,
              is_live,
              contact_email,
              contact_phone,
              domains (
                hostname,
                is_primary
              )
            )
          )
        `,
        )
        .eq("user_id", user.id)
        .eq("status", "active")
        .order("created_at", { ascending: true }),
      supabase
        .from("platform_admins")
        .select("role, mfa_required, is_active")
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("recipient_user_id", user.id)
        .is("read_at", null),
      readActiveTenantCookie(),
    ]);

  const rawRows = (membershipsRes.data ?? []) as unknown as RawMembershipRow[];
  const memberships: TenantSummary[] = rawRows
    .filter((row) => row.tenants !== null)
    .map((row) => {
      const tenant = row.tenants!;
      const firstStore = tenant.stores?.[0] ?? null;
      const primaryDomain =
        firstStore?.domains?.find((d) => d.is_primary) ?? firstStore?.domains?.[0] ?? null;

      return {
        id: tenant.id,
        business_name: tenant.business_name,
        slug: tenant.slug,
        description: tenant.description ?? null,
        category: tenant.category ?? null,
        logo_path: tenant.logo_path ?? null,
        support_email: tenant.support_email ?? null,
        contact_phone: tenant.contact_phone ?? null,
        address_json: tenant.address_json ?? {},
        timezone: tenant.timezone ?? "Africa/Lagos",
        preferences_json: tenant.preferences_json ?? {},
        country_code: tenant.country_code,
        base_currency: tenant.base_currency,
        lifecycle_status: tenant.lifecycle_status,
        role: row.role,
        store_id: firstStore?.id ?? null,
        store_name: firstStore?.name ?? null,
        subdomain: firstStore?.subdomain ?? null,
        store_is_live: firstStore ? Boolean(firstStore.is_live) : false,
        store_contact_email: firstStore?.contact_email ?? null,
        store_contact_phone: firstStore?.contact_phone ?? null,
        primary_hostname: primaryDomain?.hostname ?? null,
      };
    });

  const activeTenant = resolveActiveTenant(memberships, preferredTenantId);
  const aal = aalRes.data?.currentLevel === "aal2" ? "aal2" : "aal1";

  return {
    userId: user.id,
    email: user.email ?? "",
    emailVerified: Boolean(user.email_confirmed_at),
    aal,
    profile: (profileRes.data as UserProfile | null) ?? null,
    memberships,
    activeTenant,
    unreadNotificationsCount: notificationsRes.count ?? 0,
    platformAdmin: adminRes.data
      ? {
          role: adminRes.data.role as PlatformAdminRole,
          mfaRequired: Boolean(adminRes.data.mfa_required),
          isActive: Boolean(adminRes.data.is_active),
        }
      : null,
  };
}

/**
 * Server-side guard for merchant pages. Redirects to /login when unauthenticated.
 */
export async function requireAuthenticatedUser(): Promise<AuthenticatedContext> {
  const context = await getAuthenticatedContext();
  if (!context) {
    redirect("/login");
  }
  return context;
}

/**
 * Server-side guard for Platform Admin pages.
 * Requires both an active platform_admins record and MFA aal2 when enforced.
 */
export async function requirePlatformAdmin(
  allowedRoles?: readonly PlatformAdminRole[],
): Promise<AuthenticatedContext> {
  const context = await requireAuthenticatedUser();
  if (
    !context.platformAdmin ||
    !context.platformAdmin.isActive ||
    !isAllowedPlatformAdminRole(context.platformAdmin.role, allowedRoles)
  ) {
    redirect("/dashboard");
  }
  if (context.platformAdmin.mfaRequired && context.aal !== "aal2") {
    redirect("/admin/mfa");
  }
  return context;
}
