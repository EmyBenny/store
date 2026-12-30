import { describe, expect, it } from "vitest";
import { computeBusinessCompletion, getPublicLogoUrl } from "@/config/business";
import { resolveActiveTenant } from "@/lib/security/active-tenant";
import { businessSettingsSchema, onboardingSchema, storeSettingsSchema } from "@/modules/tenants/schemas";
import type { TenantSummary } from "@/types/database";

const TENANT_A: TenantSummary = {
  id: "11111111-1111-4111-8111-111111111111",
  business_name: "Alpha Stores",
  slug: "alpha-stores",
  description: null,
  category: null,
  logo_path: null,
  support_email: null,
  contact_phone: null,
  address_json: {},
  timezone: "Africa/Lagos",
  preferences_json: {},
  country_code: "NG",
  base_currency: "NGN",
  lifecycle_status: "active",
  role: "owner",
  store_id: "33333333-3333-4333-8333-333333333333",
  store_name: "Alpha Stores",
  subdomain: "alpha-stores",
  store_is_live: true,
  store_contact_email: null,
  store_contact_phone: null,
  primary_hostname: "alpha-stores.storepilot.com",
};

const TENANT_B: TenantSummary = {
  ...TENANT_A,
  id: "22222222-2222-4222-8222-222222222222",
  business_name: "Beta Crafts",
  slug: "beta-crafts",
  role: "manager",
};

describe("Phase 2 business settings, onboarding & active workspace resolution", () => {
  it("resolves active tenant strictly from verified memberships and ignores unknown cookie IDs", () => {
    expect(resolveActiveTenant([TENANT_A, TENANT_B], TENANT_B.id)?.id).toBe(TENANT_B.id);
    expect(
      resolveActiveTenant([TENANT_A, TENANT_B], "99999999-9999-4999-8999-999999999999")?.id,
    ).toBe(TENANT_A.id);
    expect(resolveActiveTenant([TENANT_A, TENANT_B], "not-a-uuid")?.id).toBe(TENANT_A.id);
    expect(resolveActiveTenant([], TENANT_A.id)).toBeNull();
  });

  it("validates enhanced onboarding payload including optional profile fields", () => {
    const parsed = onboardingSchema.safeParse({
      businessName: "Ada Fashion House",
      storeName: "Ada Fashion",
      subdomain: "ada-fashion",
      description: "Lagos womenswear atelier",
      category: "fashion",
      supportEmail: "hello@adafashion.ng",
      contactPhone: "+2348012345678",
      addressLine1: "12 Admiralty Way",
      city: "Lagos",
      state: "Lagos",
      postalCode: "101233",
      countryCode: "NG",
      currency: "NGN",
      timezone: "Africa/Lagos",
    });
    expect(parsed.success).toBe(true);
  });

  it("validates business settings and rejects invalid order prefixes or negative stock thresholds", () => {
    const base = {
      tenantId: TENANT_A.id,
      businessName: "Alpha Stores",
      description: "Quality goods",
      category: "general_retail",
      supportEmail: "support@alpha.ng",
      contactPhone: "+2348000000001",
      addressLine1: "1 Marina",
      addressLine2: "",
      city: "Lagos",
      state: "Lagos",
      postalCode: "100001",
      countryCode: "NG",
      currency: "NGN",
      timezone: "Africa/Lagos",
      orderPrefix: "ALP",
      lowStockThreshold: 5,
      taxInclusivePricing: false,
      customerNotesEnabled: true,
    };

    expect(businessSettingsSchema.safeParse(base).success).toBe(true);
    expect(businessSettingsSchema.safeParse({ ...base, lowStockThreshold: -1 }).success).toBe(false);
    expect(businessSettingsSchema.safeParse({ ...base, orderPrefix: "bad prefix!" }).success).toBe(
      false,
    );
  });

  it("validates store settings payload", () => {
    expect(
      storeSettingsSchema.safeParse({
        tenantId: TENANT_A.id,
        storeId: TENANT_A.store_id,
        storeName: "Alpha Online",
        isLive: true,
        contactEmail: "store@alpha.ng",
        contactPhone: "",
        timezone: "Africa/Lagos",
      }).success,
    ).toBe(true);
  });

  it("computes business completion accurately from real persisted fields", () => {
    const minimal = computeBusinessCompletion(TENANT_A, 1);
    expect(minimal.completedCount).toBe(1);
    expect(minimal.percentage).toBe(Math.round((1 / 7) * 100));

    const complete = computeBusinessCompletion(
      {
        ...TENANT_A,
        description: "Desc",
        category: "fashion",
        logo_path: `${TENANT_A.id}/branding/logo.png`,
        support_email: "hi@alpha.ng",
        contact_phone: "+234800",
        address_json: { city: "Lagos" },
      },
      2,
    );
    expect(complete.percentage).toBe(100);
  });

  it("rejects path traversal when building public logo URLs", () => {
    expect(getPublicLogoUrl("../secret/key.png")).toBeNull();
    expect(getPublicLogoUrl("/absolute/path.png")).toBeNull();
  });
});
