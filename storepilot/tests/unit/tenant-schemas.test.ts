import { describe, expect, it } from "vitest";
import { onboardingSchema, subdomainSchema } from "@/modules/tenants/schemas";

describe("tenant onboarding and subdomain rules", () => {
  it("accepts valid lowercase subdomains and trims whitespace", () => {
    const result = subdomainSchema.safeParse("  Benny-Gadgets  ");
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toBe("benny-gadgets");
    }
  });

  it("blocks reserved system and brand/bank impersonation subdomains", () => {
    for (const label of ["admin", "app", "api", "mail", "storepilot", "gtbank", "paystack"]) {
      expect(subdomainSchema.safeParse(label).success).toBe(false);
    }
  });

  it("rejects malformed DNS labels", () => {
    expect(subdomainSchema.safeParse("ab").success).toBe(false);
    expect(subdomainSchema.safeParse("-leading").success).toBe(false);
    expect(subdomainSchema.safeParse("trailing-").success).toBe(false);
    expect(subdomainSchema.safeParse("has.dot").success).toBe(false);
    expect(subdomainSchema.safeParse("has space").success).toBe(false);
  });

  it("defaults onboarding currency to NGN and validates ISO codes", () => {
    const parsed = onboardingSchema.safeParse({
      businessName: "Amanda Fashion House",
      storeName: "Amanda",
      subdomain: "amanda",
      countryCode: "NG",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.currency).toBe("NGN");
    }
  });
});
