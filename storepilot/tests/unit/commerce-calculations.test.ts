import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import {
  computeOrderTotals,
  computeRefundableRemainingMinor,
  computeShippingMinor,
  computeSubtotalMinor,
  computeTaxMinor,
  evaluateDiscountMinor,
  formatOrderNumber,
} from "@/lib/commerce/calculations";
import { escapeCsvCell } from "@/modules/commerce/service";
import { parseMajorToMinorSafe, parsePercentToBpsSafe } from "@/modules/commerce/schemas";

describe("Phase 6 BIGINT commerce calculations", () => {
  it("computes subtotal cleanly in integer minor units", () => {
    const subtotal = computeSubtotalMinor([
      { unitPriceMinor: 250000n, quantity: 2 },
      { unitPriceMinor: 125050n, quantity: 1 },
    ]);
    expect(subtotal).toBe(625050n);
  });

  it("evaluates percentage and fixed discount codes with expiry, usage limits, and currency checks", () => {
    const now = new Date("2026-12-30T00:00:00.000Z");

    const pct = evaluateDiscountMinor(
      100000n,
      "NGN",
      {
        code: "SAVE10",
        discountType: "percentage",
        valueAmount: 1000n,
        currency: "NGN",
        minPurchaseMinor: 50000n,
        maxUses: 10,
        usedCount: 2,
        startsAt: null,
        expiresAt: "2027-01-01T00:00:00.000Z",
        isActive: true,
      },
      now,
    );
    expect(pct.valid).toBe(true);
    expect(pct.discountMinor).toBe(10000n);

    const expired = evaluateDiscountMinor(
      100000n,
      "NGN",
      {
        code: "OLD",
        discountType: "fixed",
        valueAmount: 5000n,
        currency: "NGN",
        minPurchaseMinor: 0n,
        maxUses: null,
        usedCount: 0,
        startsAt: null,
        expiresAt: "2026-01-01T00:00:00.000Z",
        isActive: true,
      },
      now,
    );
    expect(expired.valid).toBe(false);

    const limitHit = evaluateDiscountMinor(
      100000n,
      "NGN",
      {
        code: "MAXED",
        discountType: "fixed",
        valueAmount: 5000n,
        currency: "NGN",
        minPurchaseMinor: 0n,
        maxUses: 5,
        usedCount: 5,
        startsAt: null,
        expiresAt: null,
        isActive: true,
      },
      now,
    );
    expect(limitHit.valid).toBe(false);

    const mismatch = evaluateDiscountMinor(
      100000n,
      "NGN",
      {
        code: "USDONLY",
        discountType: "fixed",
        valueAmount: 500n,
        currency: "USD",
        minPurchaseMinor: 0n,
        maxUses: null,
        usedCount: 0,
        startsAt: null,
        expiresAt: null,
        isActive: true,
      },
      now,
    );
    expect(mismatch.valid).toBe(false);

    // Never exceeds subtotal
    const capped = evaluateDiscountMinor(
      3000n,
      "NGN",
      {
        code: "BIG",
        discountType: "fixed",
        valueAmount: 50000n,
        currency: "NGN",
        minPurchaseMinor: 0n,
        maxUses: null,
        usedCount: 0,
        startsAt: null,
        expiresAt: null,
        isActive: true,
      },
      now,
    );
    expect(capped.discountMinor).toBe(3000n);
  });

  it("handles shipping zones, flat rate, free threshold, pickup, and digital-only orders", () => {
    expect(
      computeShippingMinor(10000n, "NG", null, false),
    ).toEqual({ shippingMinor: 0n, valid: true });

    expect(
      computeShippingMinor(
        10000n,
        "US",
        {
          methodType: "flat_rate",
          amountMinor: 250000n,
          minOrderMinor: 0n,
          zoneCountryCodes: ["NG", "GH"],
          isActive: true,
        },
        true,
      ).valid,
    ).toBe(false);

    expect(
      computeShippingMinor(
        50000n,
        "NG",
        {
          methodType: "free",
          amountMinor: 0n,
          minOrderMinor: 100000n,
          zoneCountryCodes: [],
          isActive: true,
        },
        true,
      ).valid,
    ).toBe(false);

    expect(
      computeShippingMinor(
        120000n,
        "NG",
        {
          methodType: "pickup",
          amountMinor: 0n,
          minOrderMinor: 0n,
          zoneCountryCodes: [],
          isActive: true,
        },
        true,
      ),
    ).toEqual({ shippingMinor: 0n, valid: true });
  });

  it("computes exclusive and inclusive taxes accurately with zero floats", () => {
    expect(
      computeTaxMinor(100000n, { isEnabled: true, rateBps: 750, pricesIncludeTax: false }),
    ).toBe(7500n);

    expect(
      computeTaxMinor(107500n, { isEnabled: true, rateBps: 750, pricesIncludeTax: true }),
    ).toBe(7500n);
  });

  it("computes full order totals and refundable balances", () => {
    const res = computeOrderTotals({
      lines: [{ unitPriceMinor: 50000n, quantity: 2 }],
      currency: "NGN",
      countryCode: "NG",
      hasPhysicalItems: true,
      discountRule: {
        code: "TEN",
        discountType: "percentage",
        valueAmount: 1000n,
        currency: "NGN",
        minPurchaseMinor: 0n,
        maxUses: null,
        usedCount: 0,
        startsAt: null,
        expiresAt: null,
        isActive: true,
      },
      shippingRule: {
        methodType: "flat_rate",
        amountMinor: 15000n,
        minOrderMinor: 0n,
        zoneCountryCodes: ["NG"],
        isActive: true,
      },
      taxRule: { isEnabled: true, rateBps: 750, pricesIncludeTax: false },
    });

    expect(res.subtotalMinor).toBe(100000n);
    expect(res.discountMinor).toBe(10000n);
    expect(res.shippingMinor).toBe(15000n);
    expect(res.taxMinor).toBe(6750n); // 7.5% of 90000
    expect(res.totalMinor).toBe(111750n);

    expect(computeRefundableRemainingMinor(111750n, 30000n)).toBe(81750n);
    expect(computeRefundableRemainingMinor(111750n, 200000n)).toBe(0n);
    expect(formatOrderNumber("abcdef123")).toMatch(/^SP-\d{6}-ABCDEF$/);
  });

  it("parses major amounts, percentages, and escapes CSV formula payloads", () => {
    expect(parseMajorToMinorSafe("1,250.75")).toBe(125075n);
    expect(parseMajorToMinorSafe("-10")).toBeNull();
    expect(parsePercentToBpsSafe("7.5")).toBe(750);
    expect(parsePercentToBpsSafe("101")).toBeNull();
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe('"\'=CMD|\' /C calc\'!A0"');
  });
});
