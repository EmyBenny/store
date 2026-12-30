import { z } from "zod";
import { SUPPORTED_CURRENCIES } from "@/lib/money";

export const ALLOWED_PRODUCT_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);
export const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGES_PER_PRODUCT = 10;

export const ALLOWED_DIGITAL_EXTENSIONS = new Set([
  "pdf",
  "zip",
  "epub",
  "mp3",
  "wav",
  "mp4",
  "mov",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "csv",
  "txt",
  "docx",
  "xlsx",
  "pptx",
]);
export const MAX_DIGITAL_ASSET_BYTES = 100 * 1024 * 1024;

export const categorySchema = z.object({
  tenantId: z.string().uuid(),
  categoryId: z.string().uuid().optional().or(z.literal("")),
  parentId: z.string().uuid().optional().or(z.literal("")),
  name: z.string().trim().min(2, "Category name must be at least 2 characters.").max(100),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$/, "Use lowercase letters, numbers, and hyphens."),
  description: z.string().trim().max(500).optional().default(""),
  isVisible: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
});

export const productSchema = z.object({
  tenantId: z.string().uuid(),
  productId: z.string().uuid().optional().or(z.literal("")),
  categoryId: z.string().uuid().optional().or(z.literal("")),
  name: z.string().trim().min(2, "Product name must be at least 2 characters.").max(160),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9](?:[a-z0-9-]{0,138}[a-z0-9])?$/, "Use lowercase letters, numbers, and hyphens."),
  shortDescription: z.string().trim().max(300).optional().default(""),
  description: z.string().trim().max(8000).optional().default(""),
  sku: z.string().trim().max(80).optional().default(""),
  barcode: z.string().trim().max(80).optional().default(""),
  productType: z.enum(["physical", "digital"]).default("physical"),
  brand: z.string().trim().max(100).optional().default(""),
  costPrice: z.string().trim().optional().default("0"),
  sellingPrice: z.string().trim().min(1, "Enter a selling price."),
  salePrice: z.string().trim().optional().default(""),
  currency: z.enum(SUPPORTED_CURRENCIES).default("NGN"),
  status: z.enum(["draft", "published", "archived"]).default("draft"),
  isVisible: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  allowNegativeStock: z.boolean().default(false),
  initialStock: z.coerce.number().int().min(0).max(1_000_000).default(0),
  lowStockThreshold: z.coerce.number().int().min(0).max(100_000).default(5),
  weightGrams: z.string().trim().optional().default(""),
  lengthMm: z.string().trim().optional().default(""),
  widthMm: z.string().trim().optional().default(""),
  heightMm: z.string().trim().optional().default(""),
  seoTitle: z.string().trim().max(120).optional().default(""),
  seoDescription: z.string().trim().max(320).optional().default(""),
  digitalDownloadLimit: z.string().trim().optional().default(""),
  digitalExpiryDays: z.string().trim().optional().default(""),
});

export const variantSchema = z.object({
  tenantId: z.string().uuid(),
  productId: z.string().uuid(),
  variantId: z.string().uuid().optional().or(z.literal("")),
  title: z.string().trim().min(1, "Enter a variant title.").max(160),
  sku: z.string().trim().max(80).optional().default(""),
  barcode: z.string().trim().max(80).optional().default(""),
  costPrice: z.string().trim().optional().default(""),
  sellingPrice: z.string().trim().optional().default(""),
  salePrice: z.string().trim().optional().default(""),
  initialStock: z.coerce.number().int().min(0).max(1_000_000).default(0),
  imageId: z.string().uuid().optional().or(z.literal("")),
  isActive: z.boolean().default(true),
});

export const adjustStockSchema = z.object({
  inventoryItemId: z.string().uuid(),
  movementType: z.enum(["addition", "reduction", "adjustment", "incoming"]),
  quantityDelta: z.coerce.number().int().refine((v) => v !== 0, "Enter a non-zero quantity."),
  reason: z.string().trim().max(300).optional().default(""),
});
