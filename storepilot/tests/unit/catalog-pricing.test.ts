import { describe, expect, it } from "vitest";
import {
  computeInventoryValuation,
  computeStockStatus,
  generateVariantCombinations,
  minorToEditableMajor,
  parseMajorToMinor,
  slugifyCatalogLabel,
} from "@/lib/catalog/pricing";

describe("catalog pricing & inventory utilities", () => {
  it("converts decimal strings into exact integer minor units without floating-point errors", () => {
    expect(parseMajorToMinor("0")).toBe(0n);
    expect(parseMajorToMinor("49.99")).toBe(4999n);
    expect(parseMajorToMinor("12,500.5")).toBe(1250050n);
    expect(parseMajorToMinor("19.9")).toBe(1990n);
    expect(parseMajorToMinor("100")).toBe(10000n);
    expect(parseMajorToMinor("0.14")).toBe(14n);
    expect(parseMajorToMinor("invalid")).toBeNull();
    expect(parseMajorToMinor("-5.00")).toBeNull();
    expect(parseMajorToMinor("12.345")).toBeNull();
  });

  it("formats minor units back into editable major decimal strings", () => {
    expect(minorToEditableMajor("0")).toBe("0.00");
    expect(minorToEditableMajor("1250050")).toBe("12500.50");
    expect(minorToEditableMajor(4999n)).toBe("49.99");
    expect(minorToEditableMajor(null)).toBe("");
  });

  it("computes stock status deterministically for physical and digital items", () => {
    expect(computeStockStatus(0, 5, "physical")).toBe("out_of_stock");
    expect(computeStockStatus(5, 5, "physical")).toBe("low_stock");
    expect(computeStockStatus(6, 5, "physical")).toBe("in_stock");
    expect(computeStockStatus(0, 5, "digital")).toBe("in_stock");
  });

  it("slugifies catalog labels safely", () => {
    expect(slugifyCatalogLabel("Organic Shea Butter (250ml)!")).toBe("organic-shea-butter-250ml");
    expect(slugifyCatalogLabel("   Hello   World  ")).toBe("hello-world");
  });

  it("generates bounded cartesian variant combinations", () => {
    const combos = generateVariantCombinations([
      { name: "Size", values: ["S", "M", "S"] },
      { name: "Color", values: ["Black", "Sand"] },
    ]);
    expect(combos).toHaveLength(4);
    expect(combos[0]).toEqual({ title: "S / Black", optionValues: { Size: "S", Color: "Black" } });

    const capped = generateVariantCombinations(
      [
        { name: "A", values: ["1", "2", "3", "4", "5", "6", "7", "8"] },
        { name: "B", values: ["a", "b", "c", "d", "e", "f", "g", "h"] },
      ],
      12,
    );
    expect(capped).toHaveLength(12);
  });

  it("computes inventory cost valuation grouped by currency using BigInt", () => {
    const totals = computeInventoryValuation([
      { product_type: "physical", currency: "NGN", cost_price_minor: "150000", quantity_available: 10 },
      { product_type: "physical", currency: "NGN", cost_price_minor: "50000", quantity_available: 3 },
      { product_type: "physical", currency: "USD", cost_price_minor: "1200", quantity_available: 4 },
      { product_type: "digital", currency: "NGN", cost_price_minor: "999900", quantity_available: 99 },
      { product_type: "physical", currency: "NGN", cost_price_minor: "50000", quantity_available: 0 },
    ]);
    expect(totals.NGN).toBe(1650000n);
    expect(totals.USD).toBe(4800n);
  });
});
