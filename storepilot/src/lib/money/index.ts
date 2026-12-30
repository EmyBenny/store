/**
 * Integer minor-unit monetary helpers (ISO 4217).
 * Never use floating-point arithmetic for financial calculations.
 */

export const SUPPORTED_CURRENCIES = ["NGN", "USD", "GBP", "EUR", "GHS", "KES", "ZAR"] as const;
export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];

const CURRENCY_MINOR_UNITS: Readonly<Record<CurrencyCode, number>> = {
  NGN: 2,
  USD: 2,
  GBP: 2,
  EUR: 2,
  GHS: 2,
  KES: 2,
  ZAR: 2,
};

export interface Money {
  amountMinor: bigint;
  currency: CurrencyCode;
}

/**
 * JSON- and React-Server-Component-safe monetary representation (F10).
 */
export interface SerializedMoney {
  amountMinor: string;
  currency: CurrencyCode;
}

export function isSupportedCurrency(code: string): code is CurrencyCode {
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(code.toUpperCase());
}

export function assertNonNegativeMoney(money: Money): void {
  if (money.amountMinor < 0n) {
    throw new Error("Monetary amount cannot be negative.");
  }
}

export function createMoney(
  amountMinor: bigint,
  currency: CurrencyCode,
  options?: { allowNegative?: boolean },
): Money {
  if (!options?.allowNegative && amountMinor < 0n) {
    throw new Error("Monetary amount cannot be negative.");
  }
  return { amountMinor, currency };
}

export function serializeMoney(money: Money): SerializedMoney {
  return {
    amountMinor: money.amountMinor.toString(10),
    currency: money.currency,
  };
}

export function deserializeMoney(
  serialized: SerializedMoney,
  options?: { allowNegative?: boolean },
): Money {
  if (!isSupportedCurrency(serialized.currency)) {
    throw new Error(`Unsupported currency code: ${serialized.currency}`);
  }
  if (!/^-?\d+$/.test(serialized.amountMinor)) {
    throw new Error("Serialized monetary amount must be an integer string.");
  }
  const amountMinor = BigInt(serialized.amountMinor);
  return createMoney(amountMinor, serialized.currency, options);
}

export function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new Error(`Currency mismatch: cannot combine ${a.currency} and ${b.currency}.`);
  }
}

export function addMoney(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return { amountMinor: a.amountMinor + b.amountMinor, currency: a.currency };
}

export function subtractMoney(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return { amountMinor: a.amountMinor - b.amountMinor, currency: a.currency };
}

export function multiplyMoneyByQuantity(unitPrice: Money, quantity: number): Money {
  assertNonNegativeMoney(unitPrice);
  if (!Number.isSafeInteger(quantity) || quantity < 0) {
    throw new Error("Quantity must be a non-negative safe integer.");
  }
  return {
    amountMinor: unitPrice.amountMinor * BigInt(quantity),
    currency: unitPrice.currency,
  };
}

/**
 * Computes percentage discount using integer basis points (1000 bps = 10.00%).
 * Rejects negative amounts and rounds half-up deterministically using BigInt division.
 */
export function applyBasisPointsDiscount(amount: Money, basisPoints: number): Money {
  assertNonNegativeMoney(amount);
  if (!Number.isInteger(basisPoints) || basisPoints < 0 || basisPoints > 10_000) {
    throw new Error("Basis points must be an integer between 0 and 10000.");
  }
  const discountMinor = (amount.amountMinor * BigInt(basisPoints) + 5_000n) / 10_000n;
  return {
    amountMinor: discountMinor,
    currency: amount.currency,
  };
}

/**
 * Formats integer minor units without converting through floating-point math.
 */
export function formatMoney(money: Money, locale = "en-NG"): string {
  const decimals = CURRENCY_MINOR_UNITS[money.currency];
  const factor = 10n ** BigInt(decimals);
  const negative = money.amountMinor < 0n;
  const abs = negative ? -money.amountMinor : money.amountMinor;
  const whole = abs / factor;
  const fraction = (abs % factor).toString().padStart(decimals, "0");

  const symbol =
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: money.currency,
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })
      .formatToParts(0)
      .find((part) => part.type === "currency")?.value ?? money.currency;

  const formattedWhole = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const sign = negative ? "-" : "";

  return decimals > 0
    ? `${sign}${symbol}${formattedWhole}.${fraction}`
    : `${sign}${symbol}${formattedWhole}`;
}
