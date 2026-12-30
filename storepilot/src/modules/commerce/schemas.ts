import { z } from "zod";
import { SUPPORTED_CURRENCIES } from "@/lib/money";

export const cartAddSchema = z.object({
  productSlug: z.string().trim().min(1).max(160),
  variantTitle: z.string().trim().min(1).max(160).optional().nullable(),
  quantity: z.number().int().min(1).max(50),
});

export const cartUpdateSchema = z.object({
  cartItemId: z.string().uuid(),
  quantity: z.number().int().min(0).max(50),
});

export const checkoutSubmitSchema = z.object({
  customerEmail: z.string().trim().email("Enter a valid email address.").max(180),
  firstName: z.string().trim().min(1, "First name is required.").max(80),
  lastName: z.string().trim().min(1, "Last name is required.").max(80),
  phone: z.string().trim().min(6, "Enter a valid phone number.").max(40),
  addressLine1: z.string().trim().max(200).optional().default(""),
  addressLine2: z.string().trim().max(200).optional().default(""),
  city: z.string().trim().max(100).optional().default(""),
  state: z.string().trim().max(100).optional().default(""),
  postalCode: z.string().trim().max(40).optional().default(""),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "Use a 2-letter country code.")
    .default("NG"),
  deliveryInstructions: z.string().trim().max(400).optional().default(""),
  shippingMethodId: z.string().uuid().optional().nullable(),
  discountCode: z.string().trim().max(40).optional().default(""),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
  previewToken: z.string().trim().max(200).optional().nullable(),
});

export const shippingMethodSchema = z.object({
  tenantId: z.string().uuid(),
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2, "Method name is required.").max(100),
  description: z.string().trim().max(240).optional().default(""),
  methodType: z.enum(["flat_rate", "free", "pickup"]),
  zoneCountryCodes: z.string().trim().max(200).optional().default(""),
  amountMajor: z.string().trim().optional().default("0"),
  currency: z.enum(SUPPORTED_CURRENCIES).default("NGN"),
  minOrderMajor: z.string().trim().optional().default("0"),
  estimatedDelivery: z.string().trim().max(100).optional().default(""),
  isActive: z.boolean().default(true),
});

export const taxSettingsSchema = z.object({
  tenantId: z.string().uuid(),
  isEnabled: z.boolean().default(false),
  taxLabel: z.string().trim().min(1).max(40).default("VAT"),
  ratePercent: z
    .string()
    .trim()
    .regex(/^\d{1,2}(\.\d{1,2})?$/, "Enter a tax percentage between 0 and 50.")
    .default("0"),
  pricesIncludeTax: z.boolean().default(false),
});

export const discountCodeSchema = z.object({
  tenantId: z.string().uuid(),
  id: z.string().uuid().optional(),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{3,32}$/, "Use 3–32 uppercase letters, numbers, dashes, or underscores."),
  discountType: z.enum(["percentage", "fixed"]),
  valueInput: z.string().trim().min(1, "Enter a discount value."),
  currency: z.enum(SUPPORTED_CURRENCIES).default("NGN"),
  minPurchaseMajor: z.string().trim().optional().default("0"),
  maxUses: z.string().trim().optional().default(""),
  startsAt: z.string().trim().optional().default(""),
  expiresAt: z.string().trim().optional().default(""),
  isActive: z.boolean().default(true),
});

export const merchantPaystackSettingsSchema = z.object({
  tenantId: z.string().uuid(),
  mode: z.enum(["unconfigured", "merchant_paystack", "paystack_subaccount"]),
  publicKey: z.string().trim().max(200).optional().default(""),
  secretKey: z.string().trim().max(240).optional().default(""),
  subaccountCode: z.string().trim().max(120).optional().default(""),
  platformFeePercent: z.string().trim().optional().default("0"),
  feeBearer: z.enum(["account", "subaccount"]).default("subaccount"),
  isTestMode: z.boolean().default(true),
  isEnabled: z.boolean().default(false),
});

export const orderUpdateSchema = z.object({
  tenantId: z.string().uuid(),
  orderId: z.string().uuid(),
  fulfilmentStatus: z.enum([
    "unfulfilled",
    "processing",
    "ready_for_collection",
    "shipped",
    "delivered",
    "cancelled",
    "returned",
  ]),
  trackingCarrier: z.string().trim().max(80).optional().default(""),
  trackingNumber: z.string().trim().max(120).optional().default(""),
  trackingUrl: z
    .string()
    .trim()
    .max(300)
    .optional()
    .default("")
    .refine(
      (val) => !val || /^https?:\/\//i.test(val),
      "Tracking URL must start with http:// or https://",
    ),
  internalNotes: z.string().trim().max(2000).optional().default(""),
});

export const refundRequestSchema = z.object({
  tenantId: z.string().uuid(),
  orderId: z.string().uuid(),
  amountMajor: z.string().trim().min(1, "Enter a refund amount."),
  reason: z.string().trim().max(300).optional().default(""),
});

export function parseMajorToMinorSafe(raw: string): bigint | null {
  const cleaned = raw.replace(/[,\s]/g, "");
  if (!cleaned) return 0n;
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  const whole = match[1] ?? "0";
  const frac = (match[2] ?? "").padEnd(2, "0");
  return BigInt(whole) * 100n + BigInt(frac);
}

export function parsePercentToBpsSafe(raw: string): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return 0;
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  const whole = Number(match[1] ?? "0");
  const frac = Number((match[2] ?? "").padEnd(2, "0"));
  const bps = whole * 100 + frac;
  if (!Number.isInteger(bps) || bps < 0 || bps > 10000) return null;
  return bps;
}
