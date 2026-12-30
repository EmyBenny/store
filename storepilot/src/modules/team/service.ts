import "server-only";
import crypto from "node:crypto";
import { isSupabaseConfigured } from "@/config/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { InvitationPreview, TeamMember, TenantInvitation } from "@/types/database";

export function hashInvitationToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export async function listTenantTeamMembers(
  tenantId: string,
): Promise<{ data: TeamMember[]; error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { data: [], error: null };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("list_tenant_team_members", {
    p_tenant_id: tenantId,
  });

  if (error) {
    return { data: [], error: "Could not load team members." };
  }

  const members = ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    membership_id: String(row.membership_id),
    user_id: String(row.user_id),
    full_name: row.full_name ? String(row.full_name) : null,
    email: row.email ? String(row.email) : null,
    role: row.role as TeamMember["role"],
    status: row.status as TeamMember["status"],
    created_at: String(row.created_at),
    permission_overrides: (row.permission_overrides ?? {}) as Record<string, boolean>,
  }));

  return { data: members, error: null };
}

export async function listTenantInvitations(
  tenantId: string,
): Promise<{ data: TenantInvitation[]; error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { data: [], error: null };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("tenant_invitations")
    .select(
      "id, tenant_id, email, role, status, expires_at, accepted_at, rejected_at, revoked_at, created_at",
    )
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return { data: [], error: "Invitations could not be loaded for your role." };
  }

  const now = Date.now();
  const normalized = ((data ?? []) as TenantInvitation[]).map((inv) => ({
    ...inv,
    status:
      inv.status === "pending" && new Date(inv.expires_at).getTime() <= now
        ? ("expired" as const)
        : inv.status,
  }));

  return { data: normalized, error: null };
}

export async function getInvitationPreview(
  rawToken: string,
): Promise<{ data: InvitationPreview | null; error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { data: null, error: "Supabase is not configured yet." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_invitation_preview", {
    p_token_hash: hashInvitationToken(rawToken),
  });

  if (error) {
    return { data: null, error: "Could not verify this invitation right now." };
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    return {
      data: {
        access_state: "not_found",
        business_name: null,
        invited_email: null,
        role: null,
        status: null,
        expires_at: null,
      },
      error: null,
    };
  }

  return {
    data: row as InvitationPreview,
    error: null,
  };
}
