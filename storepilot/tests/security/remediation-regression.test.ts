import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { RESERVED_SUBDOMAINS } from "@/config/reserved-subdomains";

const rootDir = path.resolve(__dirname, "../..");
const seedSql = fs.readFileSync(path.join(rootDir, "supabase/seed.sql"), "utf8");
const remSql = fs.readFileSync(
  path.join(rootDir, "supabase/migrations/20261230000004_phase1_security_remediation.sql"),
  "utf8",
);
const tenantActions = fs.readFileSync(
  path.join(rootDir, "src/modules/tenants/actions.ts"),
  "utf8",
);
const authActions = fs.readFileSync(
  path.join(rootDir, "src/modules/auth/actions.ts"),
  "utf8",
);
const middlewareSrc = fs.readFileSync(path.join(rootDir, "src/middleware.ts"), "utf8");
const mfaFormSrc = fs.readFileSync(
  path.join(rootDir, "src/app/admin/mfa/mfa-client-form.tsx"),
  "utf8",
);
const adminPageSrc = fs.readFileSync(path.join(rootDir, "src/app/admin/page.tsx"), "utf8");
const storefrontPageSrc = fs.readFileSync(
  path.join(rootDir, "src/app/sites/[tenantKey]/page.tsx"),
  "utf8",
);

describe("Phase 1 security remediation regression suite", () => {
  it("F1: seed.sql uses valid PostgreSQL -- comments with zero # shell comment lines", () => {
    const hashCommentLines = seedSql
      .split(/\r?\n/)
      .filter((line) => line.trimStart().startsWith("#"));
    expect(hashCommentLines).toEqual([]);
    expect(seedSql).toContain("'canonical_root_domain'");
    expect(seedSql).toContain("'max_tenants_per_user'");
  });

  it("F2: create_tenant_with_store drops p_root_domain, checks verified email, quota, and locks subdomain", () => {
    expect(remSql).toContain(
      "DROP FUNCTION IF EXISTS public.create_tenant_with_store(TEXT, TEXT, TEXT, CHAR, CHAR, TEXT);",
    );
    expect(remSql).toContain("email_confirmed_at");
    expect(remSql).toContain("pg_catalog.pg_advisory_xact_lock");
    expect(remSql).toContain("canonical_root_domain");
    expect(remSql).toContain("max_tenants_per_user");
    expect(tenantActions).not.toContain("p_root_domain");
    expect(tenantActions).not.toContain("error.message ||");
  });

  it("F3: RBAC escalation, protected columns, and domain insert constraints are enforced", () => {
    expect(remSql).toContain("trg_tenant_memberships_guard_columns");
    expect(remSql).toContain("trg_stores_guard_protected_columns");
    expect(remSql).toContain("role IN ('manager', 'staff')");
    expect(remSql).toContain("target.user_id <> (SELECT auth.uid())");
    expect(remSql).toContain("AND is_primary = false");
    expect(remSql).toContain("AND verified_at IS NULL");
    expect(remSql).toContain("AND hosting_provider IS NULL");
    expect(remSql).toContain("AND registrar_provider IS NULL");
    expect(remSql).toContain("AND auto_renew = false");
  });

  it("F4: public storefront RPC hides internal IDs, hidden subdomain, and lifecycle status", () => {
    const fnStart = remSql.indexOf("CREATE OR REPLACE FUNCTION public.get_public_storefront_context");
    const fnEnd = remSql.indexOf("REVOKE ALL ON FUNCTION public.get_public_storefront_context");
    const fnBody = remSql.slice(fnStart, fnEnd);
    const returnsBlock = fnBody.slice(fnBody.indexOf("RETURNS TABLE"), fnBody.indexOf("LANGUAGE plpgsql"));
    expect(returnsBlock).not.toContain("tenant_id");
    expect(returnsBlock).not.toContain("store_id");
    expect(returnsBlock).not.toContain("subdomain");
    expect(returnsBlock).not.toContain("lifecycle_status");
    expect(fnBody).toContain("s.subdomain_released_at IS NULL");
    expect(fnBody).toContain("t.lifecycle_status <> 'closed'");
    expect(remSql).toContain(
      "REVOKE ALL ON FUNCTION private.get_internal_storefront_ref(TEXT) FROM PUBLIC, anon, authenticated;",
    );
  });

  it("F5 & F8: admin MFA cleans abandoned factors, surfaces query errors, enforces host boundaries, and preserves cookies on redirect", () => {
    expect(mfaFormSrc).toContain("unenroll");
    expect(adminPageSrc).toContain("queryErrors");
    expect(remSql).toContain("trg_platform_admins_guard_mfa");
    expect(middlewareSrc).toContain("redirectWithCookies");
    expect(middlewareSrc).toContain("isStorefrontApiPathAllowed");
    expect(middlewareSrc).toContain("isAdminHostPathAllowed");
    expect(middlewareSrc).toContain("isInternalSitesPath");
  });

  it("F6: storage policies enforce nested folders, block traversal, and permit store-private DELETE", () => {
    expect(remSql).toContain("store_private_delete_tenant_member");
    expect(remSql).toContain("name NOT LIKE '%..%'");
    expect(remSql).toContain("(storage.foldername(name))[2] IS NOT NULL");
  });

  it("F7: storefront page decodes safely and renders paused view inline without internal /sites/ redirect", () => {
    expect(storefrontPageSrc).toContain("safeDecodeKey");
    expect(storefrontPageSrc).toContain("PausedStorefrontNotice");
    expect(storefrontPageSrc).not.toContain("redirect(");
  });

  it("F9: auth actions wire rate limiting and upsert user_profiles with row verification", () => {
    expect(authActions).toContain("checkRateLimit");
    expect(tenantActions).toContain("checkRateLimit");
    expect(authActions).toContain(".upsert(");
    expect(authActions).toContain('.select("id")');
    expect(authActions).toContain(".single()");
  });

  it("F11: reserved subdomains match exactly between TypeScript config and seed.sql, and lifecycle constraints exist", () => {
    const seedLabels = new Set(
      Array.from(seedSql.matchAll(/\('([a-z0-9-]+)',\s*'/g)).map((m) => m[1]),
    );
    expect(seedLabels.size).toBeGreaterThan(20);
    expect(Array.from(seedLabels).sort()).toEqual(Array.from(RESERVED_SUBDOMAINS).sort());
    expect(remSql).toContain("chk_domains_hostname_normalized");
    expect(remSql).toContain("chk_tenant_invitations_email_normalized");
    expect(remSql).toContain("idx_tenant_invitations_unique_pending");
    expect(remSql).toContain("chk_subscriptions_lifecycle_chronology");
    expect(remSql).toContain("trg_subscriptions_sync_tenant_lifecycle");
    expect(remSql).toContain("idx_audit_logs_resource");
  });
});
