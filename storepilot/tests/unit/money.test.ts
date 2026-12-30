import { describe, expect, it } from "vitest";
import { PUBLIC_PLAN_CATALOG } from "@/config/plans";
import {
  addMoney,
  applyBasisPointsDiscount,
  createMoney,
  deserializeMoney,
  formatMoney,
  multiplyMoneyByQuantity,
  serializeMoney,
  subtractMoney,
} from "@/lib/money";

describe("money utilities (BigInt minor units)", () => {
  it("adds and subtracts NGN amounts accurately without floating-point errors", () => {
    const a = createMoney(10_500_00n, "NGN"); // ₦10,500.00
    const b = createMoney(2_500_50n, "NGN"); // ₦2,500.50
    expect(addMoney(a, b).amountMinor).toBe(13_000_50n);
    expect(subtractMoney(a, b).amountMinor).toBe(7_999_50n);
  });

  it("rejects negative amounts by default (F10)", () => {
    expect(() => createMoney(-1n, "NGN")).toThrow(/negative/i);
    expect(createMoney(-100n, "NGN", { allowNegative: true }).amountMinor).toBe(-100n);
    expect(() =>
      applyBasisPointsDiscount(createMoney(-1000n, "NGN", { allowNegative: true }), 1000),
    ).toThrow(/negative/i);
  });

  it("serializes and deserializes BigInt safely across JSON/RSC boundaries (F10)", () => {
    const original = createMoney(750_000n, "NGN");
    const serialized = serializeMoney(original);
    const json = JSON.stringify(serialized);
    const roundTripped = deserializeMoney(JSON.parse(json));
    expect(roundTripped).toEqual(original);
    expect(() => JSON.stringify(PUBLIC_PLAN_CATALOG)).not.toThrow();
    expect(() => deserializeMoney({ amountMinor: "12.50", currency: "NGN" })).toThrow();
    expect(() => deserializeMoney({ amountMinor: "-500", currency: "NGN" })).toThrow(/negative/i);
  });

  it("rejects arithmetic across different ISO currencies", () => {
    const ngn = createMoney(100_00n, "NGN");
    const usd = createMoney(100_00n, "USD");
    expect(() => addMoney(ngn, usd)).toThrow(/Currency mismatch/);
    expect(() => subtractMoney(ngn, usd)).toThrow(/Currency mismatch/);
  });

  it("multiplies by integer quantity safely", () => {
    const unit = createMoney(4_999_00n, "NGN");
    expect(multiplyMoneyByQuantity(unit, 3).amountMinor).toBe(14_997_00n);
    expect(() => multiplyMoneyByQuantity(unit, 1.5)).toThrow();
    expect(() => multiplyMoneyByQuantity(unit, -1)).toThrow();
  });

  it("applies percentage discounts in integer basis points (half-up)", () => {
    const total = createMoney(1_000_00n, "NGN"); // ₦1,000.00
    expect(applyBasisPointsDiscount(total, 1500).amountMinor).toBe(150_00n); // 15%
    expect(applyBasisPointsDiscount(total, 333).amountMinor).toBe(33_30n); // 3.33%
    expect(() => applyBasisPointsDiscount(total, 10001)).toThrow();
  });

  it("formats NGN and USD minor units cleanly", () => {
    expect(formatMoney(createMoney(750_000n, "NGN"))).toContain("7,500.00");
    expect(formatMoney(createMoney(1_250n, "USD"), "en-US")).toBe("$12.50");
  });
});
