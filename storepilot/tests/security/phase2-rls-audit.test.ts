import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const rootDir = path.resolve(__dirname, "../..");
const mig0005 = fs.readFileSync(
  path.join(rootDir, "supabase/migrations/20261230000005_phase2_business_and_team.sql"),
  "utf8",
);
const teamActions = fs.readFileSync(
  path.join(rootDir, "src/modules/team/actions.ts"),
  "utf8",
);
const tenantActions = fs.readFileSync(
  path.join(rootDir, "src/modules/tenants/actions.ts"),
  "utf8",
);

describe("Phase 2 security & multi-tenant isolation audit", () => {
  it("keeps notifications table locked with FORCE RLS and immutable content guard", () => {
    expect(mig0005).toContain("ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;");
    expect(mig0005).toContain("ALTER TABLE public.notifications FORCE ROW LEVEL SECURITY;");
    expect(mig0005).toContain("trg_notifications_guard_columns");
    expect(mig0005).toContain("recipient_user_id = (SELECT auth.uid())");
  });

  it("enforces SHA-256 token hashing and email match for invitations", () => {
    expect(mig0005).toContain("v_clean_hash !~ '^[0-9a-f]{64}$'");
    expect(mig0005).toContain("v_user_email IS DISTINCT FROM pg_catalog.lower(v_inv.email)");
    expect(mig0005).toContain("email_confirmed_at");
    expect(teamActions).toContain("hashInvitationToken");
    expect(teamActions).toContain("crypto.randomBytes(32)");
  });

  it("prevents admin self-escalation, owner demotion, and admin-inviting-admin", () => {
    expect(mig0005).toContain("Admins can only invite managers or staff");
    expect(mig0005).toContain("You cannot change your own role");
    expect(mig0005).toContain("You cannot modify your own permission overrides");
    expect(mig0005).toContain("Business owners cannot be suspended from the team menu");
    expect(mig0005).toContain("Business owners cannot be removed from the team menu");
    expect(mig0005).toContain("AND role IN ('manager', 'staff')");
  });

  it("preserves canonical_root_domain and verified-email checks in enhanced create_tenant_with_store", () => {
    expect(mig0005).toContain("canonical_root_domain");
    expect(mig0005).toContain("max_tenants_per_user");
    expect(mig0005).toContain("pg_catalog.pg_advisory_xact_lock");
    expect(mig0005).not.toContain("p_root_domain");
  });

  it("revokes PUBLIC and anon execution from all Phase 2 SECURITY DEFINER RPCs", () => {
    const rpcNames = [
      "create_tenant_with_store",
      "create_tenant_invitation",
      "revoke_tenant_invitation",
      "get_invitation_preview",
      "accept_tenant_invitation",
      "reject_tenant_invitation",
      "list_tenant_team_members",
      "update_tenant_member_role",
      "update_tenant_member_status",
      "remove_tenant_member",
      "set_staff_permission_override",
      "record_tenant_audit_event",
    ];
    for (const name of rpcNames) {
      expect(mig0005, `Missing REVOKE for ${name}`).toMatch(
        new RegExp(`REVOKE ALL ON FUNCTION public\\.${name}\\([^)]*\\) FROM PUBLIC, anon;`),
      );
    }
  });

  it("validates logo uploads server-side and blocks SVG", () => {
    expect(tenantActions).toContain("ALLOWED_LOGO_TYPES");
    expect(tenantActions).toContain("MAX_LOGO_BYTES");
    expect(tenantActions).toContain("SVG is blocked");
    expect(tenantActions).toContain("verifyTenantRole");
  });

  it("keeps allowlisted audit event logging instead of unrestricted audit inserts", () => {
    expect(mig0005).toContain("Audit action is not allowlisted");
    expect(mig0005).toContain("'tenant.settings_updated'");
  });
});
