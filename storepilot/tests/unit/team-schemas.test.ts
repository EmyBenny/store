import { describe, expect, it } from "vitest";
import {
  invitationTokenSchema,
  inviteMemberSchema,
  setPermissionOverrideSchema,
  updateMemberRoleSchema,
} from "@/modules/team/schemas";

const VALID_TENANT_ID = "11111111-1111-4111-8111-111111111111";
const VALID_MEMBER_ID = "22222222-2222-4222-8222-222222222222";

describe("Phase 2 team schemas", () => {
  it("normalizes invited email and accepts valid non-owner roles", () => {
    const parsed = inviteMemberSchema.safeParse({
      tenantId: VALID_TENANT_ID,
      email: "  Staff@Example.COM  ",
      role: "manager",
      expiresInDays: 7,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe("staff@example.com");
      expect(parsed.data.role).toBe("manager");
    }
  });

  it("blocks inviting someone as owner", () => {
    const parsed = inviteMemberSchema.safeParse({
      tenantId: VALID_TENANT_ID,
      email: "coowner@example.com",
      role: "owner",
    });
    expect(parsed.success).toBe(false);
  });

  it("enforces invitation expiry bounds (1 to 30 days)", () => {
    expect(
      inviteMemberSchema.safeParse({
        tenantId: VALID_TENANT_ID,
        email: "a@b.com",
        role: "staff",
        expiresInDays: 0,
      }).success,
    ).toBe(false);
    expect(
      inviteMemberSchema.safeParse({
        tenantId: VALID_TENANT_ID,
        email: "a@b.com",
        role: "staff",
        expiresInDays: 31,
      }).success,
    ).toBe(false);
  });

  it("validates base64url invitation tokens and rejects malformed strings", () => {
    expect(invitationTokenSchema.safeParse("a".repeat(43)).success).toBe(true);
    expect(invitationTokenSchema.safeParse("short").success).toBe(false);
    expect(invitationTokenSchema.safeParse("../bad-token-value-12345678901234567890").success).toBe(
      false,
    );
  });

  it("blocks promoting to owner via role update schema", () => {
    expect(
      updateMemberRoleSchema.safeParse({ membershipId: VALID_MEMBER_ID, role: "owner" }).success,
    ).toBe(false);
    expect(
      updateMemberRoleSchema.safeParse({ membershipId: VALID_MEMBER_ID, role: "admin" }).success,
    ).toBe(true);
  });

  it("accepts only allowlisted permission override keys", () => {
    expect(
      setPermissionOverrideSchema.safeParse({
        tenantId: VALID_TENANT_ID,
        membershipId: VALID_MEMBER_ID,
        permissionKey: "inventory.write",
        mode: "grant",
      }).success,
    ).toBe(true);
    expect(
      setPermissionOverrideSchema.safeParse({
        tenantId: VALID_TENANT_ID,
        membershipId: VALID_MEMBER_ID,
        permissionKey: "superadmin.all",
        mode: "grant",
      }).success,
    ).toBe(false);
  });
});
