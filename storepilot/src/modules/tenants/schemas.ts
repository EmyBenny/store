import { z } from "zod";
import { BUSINESS_CATEGORIES } from "@/config/business";
import { isReservedSubdomain } from "@/config/reserved-subdomains";
import { SUPPORTED_CURRENCIES } from "@/lib/money";

const CATEGORY_VALUES = BUSINESS_CATEGORIES.map((c) => c.value) as [string, ...string[]];

export const subdomainSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Store address must be at least 3 characters.")
  .max(63, "Store address must be 63 characters or fewer.")
  .regex(
    /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/,
    "Use only lowercase letters, numbers, and hyphens (cannot start or end with a hyphen).",
  )
  .refine(
    (label) => !isReservedSubdomain(label),
    "This store address is reserved. Please choose another.",
  );

const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .refine((val) => val === "" || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val), {
    message: "Enter a valid email address.",
  })
  .transform((val) => (val === "" ? null : val));

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer.`)
    .transform((val) => (val === "" ? null : val));

export const onboardingSchema = z.object({
  businessName: z
    .string()
    .trim()
    .min(2, "Enter your business name.")
    .max(120, "Business name must be 120 characters or fewer."),
  storeName: z
    .string()
    .trim()
    .min(2, "Enter your store name.")
    .max(120, "Store name must be 120 characters or fewer."),
  subdomain: subdomainSchema,
  description: optionalText(500, "Description").optional().default(""),
  category: z
    .string()
    .trim()
    .refine((v) => v === "" || CATEGORY_VALUES.includes(v), "Choose a valid category.")
    .transform((v) => (v === "" ? null : v))
    .optional()
    .default(""),
  supportEmail: optionalEmail.optional().default(""),
  contactPhone: optionalText(40, "Phone number").optional().default(""),
  addressLine1: optionalText(160, "Address line 1").optional().default(""),
  city: optionalText(80, "City").optional().default(""),
  state: optionalText(80, "State / Province").optional().default(""),
  postalCode: optionalText(24, "Postal code").optional().default(""),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "Select a valid country."),
  currency: z.enum(SUPPORTED_CURRENCIES).default("NGN"),
  timezone: z
    .string()
    .trim()
    .min(3, "Select a valid timezone.")
    .max(64, "Select a valid timezone.")
    .default("Africa/Lagos"),
});

export const businessSettingsSchema = z.object({
  tenantId: z.string().uuid("Invalid business workspace."),
  businessName: z
    .string()
    .trim()
    .min(2, "Enter your business name.")
    .max(120, "Business name must be 120 characters or fewer."),
  description: optionalText(500, "Description"),
  category: z
    .string()
    .trim()
    .refine((v) => v === "" || CATEGORY_VALUES.includes(v), "Choose a valid category.")
    .transform((v) => (v === "" ? null : v)),
  supportEmail: optionalEmail,
  contactPhone: optionalText(40, "Phone number"),
  addressLine1: optionalText(160, "Address line 1"),
  addressLine2: optionalText(160, "Address line 2"),
  city: optionalText(80, "City"),
  state: optionalText(80, "State / Province"),
  postalCode: optionalText(24, "Postal code"),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "Select a valid country."),
  currency: z.enum(SUPPORTED_CURRENCIES),
  timezone: z
    .string()
    .trim()
    .min(3, "Select a valid timezone.")
    .max(64, "Select a valid timezone."),
  orderPrefix: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === "" || /^[A-Z0-9-]{2,10}$/.test(v), {
      message: "Use 2-10 uppercase letters, numbers, or hyphens.",
    }),
  lowStockThreshold: z.coerce
    .number()
    .int("Must be a whole number.")
    .min(0, "Cannot be negative.")
    .max(10000, "Must be 10,000 or fewer."),
  taxInclusivePricing: z.boolean(),
  customerNotesEnabled: z.boolean(),
});

export const storeSettingsSchema = z.object({
  tenantId: z.string().uuid("Invalid business workspace."),
  storeId: z.string().uuid("Invalid store record."),
  storeName: z
    .string()
    .trim()
    .min(2, "Enter your store name.")
    .max(120, "Store name must be 120 characters or fewer."),
  isLive: z.boolean(),
  contactEmail: optionalEmail,
  contactPhone: optionalText(40, "Store phone"),
  timezone: z
    .string()
    .trim()
    .min(3, "Select a valid timezone.")
    .max(64, "Select a valid timezone."),
});

export const switchTenantSchema = z.object({
  tenantId: z.string().uuid("Invalid business workspace."),
});

export const ALLOWED_LOGO_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

export const MAX_LOGO_BYTES = 5 * 1024 * 1024;
