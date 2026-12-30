import { describe, expect, it } from "vitest";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from "@/modules/auth/schemas";

describe("auth validation schemas", () => {
  it("normalizes login email and requires password", () => {
    const parsed = loginSchema.safeParse({
      email: "  Founder@Example.COM ",
      password: "Password123",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe("founder@example.com");
    }
    expect(loginSchema.safeParse({ email: "bad", password: "x" }).success).toBe(false);
  });

  it("enforces strong registration passwords and matching confirmation", () => {
    expect(
      registerSchema.safeParse({
        fullName: "Adaeze Okafor",
        email: "adaeze@store.ng",
        password: "short",
        confirmPassword: "short",
      }).success,
    ).toBe(false);

    expect(
      registerSchema.safeParse({
        fullName: "Adaeze Okafor",
        email: "adaeze@store.ng",
        password: "StrongPassword123",
        confirmPassword: "DifferentPassword123",
      }).success,
    ).toBe(false);

    expect(
      registerSchema.safeParse({
        fullName: "Adaeze Okafor",
        email: "adaeze@store.ng",
        password: "StrongPassword123",
        confirmPassword: "StrongPassword123",
      }).success,
    ).toBe(true);
  });

  it("validates forgot password email and profile phone/locale", () => {
    expect(forgotPasswordSchema.safeParse({ email: "owner@business.com" }).success).toBe(true);
    expect(
      updateProfileSchema.safeParse({
        fullName: "Benedict Okon",
        phone: "+234 803 123 4567",
        preferredLocale: "en-NG",
      }).success,
    ).toBe(true);
    expect(
      updateProfileSchema.safeParse({
        fullName: "Benedict Okon",
        phone: "not-a-phone!!",
        preferredLocale: "en-NG",
      }).success,
    ).toBe(false);
  });
});
