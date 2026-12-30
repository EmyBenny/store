/**
 * Pure integer BIGINT commerce calculation utilities.
 * ZERO floating-point math for prices, discounts, shipping, taxes, or refunds.
 */

export interface PricedCartLineInput {
  unitPriceMinor: bigint;
  quantity: number;
}

export interface DiscountRuleInput {
  code: string;
  discountType: "percentage" | "fixed";
  valueAmount: bigint; // percentage basis points (e.g. 1000 = 10%) OR fixed minor units
  currency: string;
  minPurchaseMinor: bigint;
  maxUses: number | null;
  usedCount: number;
  startsAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
}

export interface ShippingRuleInput {
  methodType: "flat_rate" | "free" | "pickup";
  amountMinor: bigint;
  minOrderMinor: bigint;
  zoneCountryCodes: string[];
  isActive: boolean;
}

export interface TaxRuleInput {
  isEnabled: boolean;
  rateBps: number; // e.g. 750 = 7.5%
  pricesIncludeTax: boolean;
}

export function computeSubtotalMinor(lines: ReadonlyArray<PricedCartLineInput>): bigint {
  let total = 0n;
  for (const line of lines) {
    if (line.quantity <= 0 || line.unitPriceMinor < 0n) continue;
    total += line.unitPriceMinor * BigInt(line.quantity);
  }
  return total;
}

export function evaluateDiscountMinor(
  subtotalMinor: bigint,
  currency: string,
  rule: DiscountRuleInput | null,
  now = new Date(),
): { discountMinor: bigint; valid: boolean; reason?: string } {
  if (!rule) return { discountMinor: 0n, valid: false, reason: "Discount code not found." };
  if (!rule.isActive) return { discountMinor: 0n, valid: false, reason: "Discount code is inactive." };
  if (rule.startsAt && new Date(rule.startsAt) > now) {
    return { discountMinor: 0n, valid: false, reason: "Discount code is not active yet." };
  }
  if (rule.expiresAt && new Date(rule.expiresAt) < now) {
    return { discountMinor: 0n, valid: false, reason: "Discount code has expired." };
  }
  if (rule.maxUses !== null && rule.usedCount >= rule.maxUses) {
    return { discountMinor: 0n, valid: false, reason: "Discount code usage limit reached." };
  }
  if (subtotalMinor < rule.minPurchaseMinor) {
    return { discountMinor: 0n, valid: false, reason: "Minimum purchase requirement not met." };
  }
  if (rule.discountType === "fixed" && rule.currency.toUpperCase() !== currency.toUpperCase()) {
    return { discountMinor: 0n, valid: false, reason: "Discount code currency mismatch." };
  }

  let discount = 0n;
  if (rule.discountType === "percentage") {
    const cappedBps = rule.valueAmount > 10000n ? 10000n : rule.valueAmount;
    discount = (subtotalMinor * cappedBps) / 10000n;
  } else {
    discount = rule.valueAmount;
  }

  if (discount > subtotalMinor) discount = subtotalMinor;
  return { discountMinor: discount, valid: true };
}

export function computeShippingMinor(
  subtotalAfterDiscountMinor: bigint,
  countryCode: string,
  rule: ShippingRuleInput | null,
  hasPhysicalItems: boolean,
): { shippingMinor: bigint; valid: boolean; reason?: string } {
  if (!hasPhysicalItems) {
    return { shippingMinor: 0n, valid: true };
  }
  if (!rule || !rule.isActive) {
    return { shippingMinor: 0n, valid: false, reason: "Select a valid shipping method." };
  }
  if (
    rule.zoneCountryCodes.length > 0 &&
    !rule.zoneCountryCodes.map((c) => c.toUpperCase()).includes(countryCode.toUpperCase())
  ) {
    return { shippingMinor: 0n, valid: false, reason: "Shipping method is unavailable for your country." };
  }
  if (rule.methodType === "free" || rule.methodType === "pickup") {
    if (subtotalAfterDiscountMinor < rule.minOrderMinor) {
      return { shippingMinor: 0n, valid: false, reason: "Minimum order not met for this shipping option." };
    }
    return { shippingMinor: 0n, valid: true };
  }
  return { shippingMinor: rule.amountMinor, valid: true };
}

export function computeTaxMinor(taxableAmountMinor: bigint, tax: TaxRuleInput | null): bigint {
  if (!tax || !tax.isEnabled || tax.rateBps <= 0 || taxableAmountMinor <= 0n) return 0n;
  const bps = BigInt(Math.min(5000, tax.rateBps));
  if (tax.pricesIncludeTax) {
    // Tax portion already inside inclusive price: amount * rate / (10000 + rate)
    return (taxableAmountMinor * bps) / (10000n + bps);
  }
  return (taxableAmountMinor * bps) / 10000n;
}

export function computeOrderTotals(input: {
  lines: ReadonlyArray<PricedCartLineInput>;
  currency: string;
  countryCode: string;
  hasPhysicalItems: boolean;
  discountRule: DiscountRuleInput | null;
  shippingRule: ShippingRuleInput | null;
  taxRule: TaxRuleInput | null;
}) {
  const subtotalMinor = computeSubtotalMinor(input.lines);
  const discountResult = input.discountRule
    ? evaluateDiscountMinor(subtotalMinor, input.currency, input.discountRule)
    : { discountMinor: 0n, valid: true };

  const afterDiscount = subtotalMinor - discountResult.discountMinor;
  const shippingResult = computeShippingMinor(
    afterDiscount,
    input.countryCode,
    input.shippingRule,
    input.hasPhysicalItems,
  );

  const taxMinor = computeTaxMinor(afterDiscount, input.taxRule);
  const taxAdded = input.taxRule?.pricesIncludeTax ? 0n : taxMinor;
  const totalMinor = afterDiscount + shippingResult.shippingMinor + taxAdded;

  return {
    subtotalMinor,
    discountMinor: discountResult.discountMinor,
    discountValid: discountResult.valid,
    discountReason: discountResult.reason,
    shippingMinor: shippingResult.shippingMinor,
    shippingValid: shippingResult.valid,
    shippingReason: shippingResult.reason,
    taxMinor,
    totalMinor,
  };
}

export function computeRefundableRemainingMinor(
  paidTotalMinor: bigint,
  alreadyRefundedMinor: bigint,
): bigint {
  const remaining = paidTotalMinor - alreadyRefundedMinor;
  return remaining > 0n ? remaining : 0n;
}

export function formatOrderNumber(randomSuffixHex: string): string {
  const now = new Date();
  const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  return `SP-${ym}-${randomSuffixHex.slice(0, 6).toUpperCase()}`;
}
