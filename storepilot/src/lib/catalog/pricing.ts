import type { StockStatus } from "@/types/catalog";

/**
 * Parses a decimal currency input string into BIGINT minor units (2 decimal places)
 * using pure string/integer arithmetic — ZERO floating-point multiplication.
 * Example: "12500.5" -> 1250050n, "0" -> 0n, "49.99" -> 4999n
 */
export function parseMajorToMinor(raw: string | null | undefined): bigint | null {
  if (raw === null || raw === undefined) return null;
  const cleaned = raw.trim().replace(/,/g, "");
  if (cleaned === "") return null;
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const [whole = "0", frac = ""] = cleaned.split(".");
  const paddedFrac = frac.padEnd(2, "0");
  return BigInt(whole) * 100n + BigInt(paddedFrac);
}

/**
 * Formats integer minor units back into a plain editable major-unit string.
 * Example: "1250050" -> "12500.50"
 */
export function minorToEditableMajor(minor: string | bigint | null | undefined): string {
  if (minor === null || minor === undefined || minor === "") return "";
  const value = typeof minor === "bigint" ? minor : BigInt(minor);
  const abs = value < 0n ? -value : value;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, "0");
  return `${value < 0n ? "-" : ""}${whole.toString()}.${frac}`;
}

/**
 * Computes stock status deterministically.
 */
export function computeStockStatus(
  available: number,
  threshold: number,
  productType: "physical" | "digital" = "physical",
): StockStatus {
  if (productType === "digital") return "in_stock";
  if (available <= 0) return "out_of_stock";
  if (available <= threshold) return "low_stock";
  return "in_stock";
}

/**
 * Normalizes a human name into a URL-safe tenant-scoped slug.
 */
export function slugifyCatalogLabel(input: string, maxLen = 120): string {
  const slug = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLen)
    .replace(/-+$/g, "");
  return slug;
}

export interface VariantOptionGroup {
  name: string;
  values: string[];
}

export interface GeneratedVariantCombo {
  title: string;
  optionValues: Record<string, string>;
}

/**
 * Generates cartesian product combinations from variant option groups.
 * Caps total generated combinations to 50 to prevent runaway inserts.
 */
export function generateVariantCombinations(
  groups: VariantOptionGroup[],
  maxCombinations = 50,
): GeneratedVariantCombo[] {
  const validGroups = groups
    .map((g) => ({
      name: g.name.trim(),
      values: Array.from(new Set(g.values.map((v) => v.trim()).filter(Boolean))),
    }))
    .filter((g) => g.name.length > 0 && g.values.length > 0);

  if (validGroups.length === 0) return [];

  let results: GeneratedVariantCombo[] = [{ title: "", optionValues: {} }];

  for (const group of validGroups) {
    const next: GeneratedVariantCombo[] = [];
    for (const existing of results) {
      for (const value of group.values) {
        if (next.length >= maxCombinations) break;
        next.push({
          title: existing.title ? `${existing.title} / ${value}` : value,
          optionValues: { ...existing.optionValues, [group.name]: value },
        });
      }
      if (next.length >= maxCombinations) break;
    }
    results = next;
  }

  return results;
}

/**
 * Computes total inventory valuation in integer minor units grouped by currency.
 */
export function computeInventoryValuation(
  items: ReadonlyArray<{
    product_type: "physical" | "digital";
    currency: string;
    cost_price_minor: string;
    quantity_available: number;
  }>,
): Record<string, bigint> {
  const totals: Record<string, bigint> = {};
  for (const item of items) {
    if (item.product_type !== "physical") continue;
    if (item.quantity_available <= 0) continue;
    const cost = BigInt(item.cost_price_minor || "0");
    if (cost <= 0n) continue;
    totals[item.currency] = (totals[item.currency] ?? 0n) + cost * BigInt(item.quantity_available);
  }
  return totals;
}
