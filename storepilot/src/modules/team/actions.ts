"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/config/env";
import { writeActiveTenantCookie } from "@/lib/security/active-tenant";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  invitationTokenSchema,
  inviteMemberSchema,
  removeMemberSchema,
  revokeInvitationSchema,
  setPermissionOverrideSchema,
  updateMemberRoleSchema,
  updateMemberStatusSchema,
} from "@/modules/team/schemas";
import { hashInvitationToken } from "@/modules/team/service";
import type { ActionResult } from "@/types/auth";

export interface InviteCreatedData {
  invitationId: string;
  email: string;
  role: string;
  expiresAt: string;
  invitePath: string;
}

export async function inviteMemberAction(
  _prevState: ActionResult<InviteCreatedData> | null,
  formData: FormData,
): Promise<ActionResult<InviteCreatedData>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, message: "Supabase is not configured yet." };
  }

  const parsed = inviteMemberSchema.safeParse({
    tenantId: formData.get("tenantId"),
    email: formData.get("email"),
    role: formData.get("role"),
    expiresInDays: formData.get("expiresInDays") ?? 7,
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Please sign in first." };
  }

  const rl = await checkRateLimit("team.invite", user.id, 20, 60 * 60 * 1000);
  if (!rl.allowed) {
    return {
      ok: false,
      message: "Too many invitations created recently. Please wait before sending more.",
    };
  }

  // Only the SHA-256 hash is stored in PostgreSQL; the raw token is returned once.
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashInvitationToken(rawToken);
  const expiresInHours = parsed.data.expiresInDays * 24;

  const { data, error } = await supabase.rpc("create_tenant_invitation", {
    p_tenant_id: parsed.data.tenantId,
    p_email: parsed.data.email,
    p_role: parsed.data.role,
    p_token_hash: tokenHash,
    p_expires_in_hours: expiresInHours,
  });

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        message: "This person already belongs to the business or has a pending invitation.",
      };
    }
    if (error.code === "42501") {
      return {
        ok: false,
        message: "You do not have permission to invite that role.",
      };
    }
    return { ok: false, message: "Could not create the invitation right now." };
  }

  const row = Array.isArray(data) ? data[0] : data;
  revalidatePath("/dashboard/team");

  return {
    ok: true,
    message:
      "Invitation created. Email delivery is not configured yet — copy and share this one-time link securely with the invitee.",
    data: {
      invitationId: String(row.invitation_id),
      email: String(row.email),
      role: String(row.role),
      expiresAt: String(row.expires_at),
      invitePath: `/invitations/${rawToken}`,
    },
  };
}

export async function revokeInvitationAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, message: "Supabase is not configured yet." };
  }

  const parsed = revokeInvitationSchema.safeParse({
    invitationId: formData.get("invitationId"),
  });

  if (!parsed.success) {
    return { ok: false, message: "Invalid invitation identifier." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("revoke_tenant_invitation", {
    p_invitation_id: parsed.data.invitationId,
  });

  if (error) {
    if (error.code === "42501") {
      return { ok: false, message: "You do not have permission to revoke this invitation." };
    }
    return { ok: false, message: "Could not revoke this invitation." };
  }

  revalidatePath("/dashboard/team");
  return { ok: true, message: "Invitation revoked." };
}

export async function acceptInvitationAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, message: "Supabase is not configured yet." };
  }

  const tokenParsed = invitationTokenSchema.safeParse(formData.get("token"));
  if (!tokenParsed.success) {
    return { ok: false, message: "This invitation link is invalid." };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/invitations/${tokenParsed.data}`)}`);
  }

  const rl = await checkRateLimit("team.invite_accept", user.id, 15, 60 * 60 * 1000);
  if (!rl.allowed) {
    return { ok: false, message: "Too many attempts. Please wait and try again." };
  }

  const { data, error } = await supabase.rpc("accept_tenant_invitation", {
    p_token_hash: hashInvitationToken(tokenParsed.data),
  });

  if (error) {
    if (error.code === "42501") {
      return {
        ok: false,
        message:
          "Make sure your email is verified and matches the email address this invitation was sent to.",
      };
    }
    if (error.code === "23505") {
      return { ok: false, message: "You are already a member of this business." };
    }
    if (error.code === "22023") {
      return { ok: false, message: "This invitation has expired or is no longer active." };
    }
    return { ok: false, message: "Could not accept this invitation right now." };
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (row?.tenant_id) {
    await writeActiveTenantCookie(String(row.tenant_id));
  }

  revalidatePath("/dashboard", "layout");
  redirect("/dashboard");
}

export async function rejectInvitationAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, message: "Supabase is not configured yet." };
  }

  const tokenParsed = invitationTokenSchema.safeParse(formData.get("token"));
  if (!tokenParsed.success) {
    return { ok: false, message: "This invitation link is invalid." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("reject_tenant_invitation", {
    p_token_hash: hashInvitationToken(tokenParsed.data),
  });

  if (error) {
    if (error.code === "42501") {
      return {
        ok: false,
        message: "Sign in with the invited email address to decline this invitation.",
      };
    }
    return { ok: false, message: "Could not decline this invitation right now." };
  }

  revalidatePath(`/invitations/${tokenParsed.data}`);
  return { ok: true, message: "Invitation declined." };
}

export async function updateMemberRoleAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, message: "Supabase is not configured yet." };
  }

  const parsed = updateMemberRoleSchema.safeParse({
    membershipId: formData.get("membershipId"),
    role: formData.get("role"),
  });

  if (!parsed.success) {
    return { ok: false, message: "Select a valid role." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("update_tenant_member_role", {
    p_membership_id: parsed.data.membershipId,
    p_new_role: parsed.data.role,
  });

  if (error) {
    if (error.code === "42501") {
      return { ok: false, message: "You do not have permission to assign that role." };
    }
    return { ok: false, message: "Could not update team member role." };
  }

  revalidatePath("/dashboard/team");
  return { ok: true, message: "Role updated." };
}

export async function updateMemberStatusAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, message: "Supabase is not configured yet." };
  }

  const parsed = updateMemberStatusSchema.safeParse({
    membershipId: formData.get("membershipId"),
    status: formData.get("status"),
  });

  if (!parsed.success) {
    return { ok: false, message: "Invalid member status update." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("update_tenant_member_status", {
    p_membership_id: parsed.data.membershipId,
    p_new_status: parsed.data.status,
  });

  if (error) {
    if (error.code === "42501") {
      return { ok: false, message: "You do not have permission to change this member's status." };
    }
    return { ok: false, message: "Could not update team member status." };
  }

  revalidatePath("/dashboard/team");
  return {
    ok: true,
    message: parsed.data.status === "suspended" ? "Member suspended." : "Member reactivated.",
  };
}

export async function removeMemberAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, message: "Supabase is not configured yet." };
  }

  const parsed = removeMemberSchema.safeParse({
    membershipId: formData.get("membershipId"),
  });

  if (!parsed.success) {
    return { ok: false, message: "Invalid team member." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("remove_tenant_member", {
    p_membership_id: parsed.data.membershipId,
  });

  if (error) {
    if (error.code === "42501") {
      return { ok: false, message: "You do not have permission to remove this member." };
    }
    return { ok: false, message: "Could not remove this team member." };
  }

  revalidatePath("/dashboard/team");
  return { ok: true, message: "Team member removed." };
}

export async function setPermissionOverrideAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, message: "Supabase is not configured yet." };
  }

  const parsed = setPermissionOverrideSchema.safeParse({
    tenantId: formData.get("tenantId"),
    membershipId: formData.get("membershipId"),
    permissionKey: formData.get("permissionKey"),
    mode: formData.get("mode"),
  });

  if (!parsed.success) {
    return { ok: false, message: "Invalid permission override." };
  }

  const pGranted =
    parsed.data.mode === "grant" ? true : parsed.data.mode === "deny" ? false : null;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_staff_permission_override", {
    p_tenant_id: parsed.data.tenantId,
    p_membership_id: parsed.data.membershipId,
    p_permission_key: parsed.data.permissionKey,
    p_granted: pGranted,
  });

  if (error) {
    if (error.code === "42501") {
      return { ok: false, message: "You do not have permission to change those overrides." };
    }
    return { ok: false, message: "Could not save permission override." };
  }

  revalidatePath("/dashboard/team");
  return { ok: true, message: "Permission override saved." };
}
