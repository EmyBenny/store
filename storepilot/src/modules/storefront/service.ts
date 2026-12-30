import "server-only";
import crypto from "node:crypto";
import { isSupabaseConfigured } from "@/config/env";
import { isStorefrontThemeKey } from "@/config/storefront-themes";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  PublicStorefrontBundle,
  PublicStorefrontCategory,
  PublicStorefrontProduct,
  PublicStorefrontProductDetail,
  StorefrontConfigRecord,
  StorefrontDocument,
  StorefrontPublicationStatus,
} from "@/types/storefront";

export function hashPreviewToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export async function getTenantStorefrontConfig(
  tenantId: string,
  storeId: string,
): Promise<{ data: StorefrontConfigRecord | null; error: string | null }> {
  if (!isSupabaseConfigured()) return { data: null, error: null };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("storefront_configs")
    .select(
      "id, tenant_id, store_id, publication_status, theme_key, draft_config, published_config, published_version, published_at, seo_title, seo_description, favicon_path, updated_at",
    )
    .eq("tenant_id", tenantId)
    .eq("store_id", storeId)
    .maybeSingle();

  if (error) {
    return { data: null, error: "Could not load storefront configuration." };
  }

  if (!data) return { data: null, error: null };

  return {
    data: {
      id: data.id,
      tenant_id: data.tenant_id,
      store_id: data.store_id,
      publication_status: data.publication_status as StorefrontPublicationStatus,
      theme_key: isStorefrontThemeKey(data.theme_key) ? data.theme_key : "modern-minimal",
      draft_config: (data.draft_config ?? {}) as Partial<StorefrontDocument>,
      published_config: (data.published_config ?? null) as Partial<StorefrontDocument> | null,
      published_version: Number(data.published_version ?? 0),
      published_at: data.published_at,
      seo_title: data.seo_title,
      seo_description: data.seo_description,
      favicon_path: data.favicon_path,
      updated_at: data.updated_at,
    },
    error: null,
  };
}

export async function getStorefrontBundle(
  tenantKey: string,
  previewToken?: string | null,
): Promise<PublicStorefrontBundle | null> {
  if (!isSupabaseConfigured()) return null;

  const cleanKey = tenantKey.trim().toLowerCase();
  if (!cleanKey) return null;

  const supabase = await createSupabaseServerClient();
  const cleanToken = previewToken?.trim() || null;

  if (cleanToken) {
    const { data, error } = await supabase.rpc("get_preview_storefront_bundle", {
      p_key: cleanKey,
      p_token_hash: hashPreviewToken(cleanToken),
    });
    if (!error && Array.isArray(data) && data.length > 0) {
      return normalizeBundle(data[0] as Record<string, unknown>);
    }
  } else {
    // Also check if an authenticated tenant member explicitly hits ?preview=1
    const { data, error } = await supabase.rpc("get_public_storefront_bundle", {
      p_key: cleanKey,
    });
    if (error || !Array.isArray(data) || data.length === 0) {
      return null;
    }
    return normalizeBundle(data[0] as Record<string, unknown>);
  }

  return null;
}

export async function getAuthenticatedMemberPreviewBundle(
  tenantKey: string,
): Promise<PublicStorefrontBundle | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_preview_storefront_bundle", {
    p_key: tenantKey.trim().toLowerCase(),
    p_token_hash: null,
  });
  if (error || !Array.isArray(data) || data.length === 0) {
    return null;
  }
  return normalizeBundle(data[0] as Record<string, unknown>);
}

function normalizeBundle(row: Record<string, unknown>): PublicStorefrontBundle {
  const themeKey = String(row.theme_key ?? "modern-minimal");
  return {
    store_name: String(row.store_name ?? "Store"),
    business_name: String(row.business_name ?? row.store_name ?? "Store"),
    default_currency: String(row.default_currency ?? "NGN"),
    availability: (row.availability as "live" | "paused" | "draft") ?? "draft",
    theme_key: isStorefrontThemeKey(themeKey) ? themeKey : "modern-minimal",
    config: (row.config ?? {}) as Partial<StorefrontDocument>,
    seo_title: row.seo_title ? String(row.seo_title) : null,
    seo_description: row.seo_description ? String(row.seo_description) : null,
    favicon_path: row.favicon_path ? String(row.favicon_path) : null,
    logo_path: row.logo_path ? String(row.logo_path) : null,
    support_email: row.support_email ? String(row.support_email) : null,
    contact_phone: row.contact_phone ? String(row.contact_phone) : null,
    address_json: (row.address_json ?? {}) as PublicStorefrontBundle["address_json"],
    canonical_hostname: row.canonical_hostname ? String(row.canonical_hostname) : null,
    is_preview: Boolean(row.is_preview),
  };
}

export async function getPublicStorefrontCategories(
  tenantKey: string,
  previewToken?: string | null,
): Promise<PublicStorefrontCategory[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_public_storefront_categories", {
    p_key: tenantKey.trim().toLowerCase(),
    p_preview_token_hash: previewToken ? hashPreviewToken(previewToken) : null,
  });
  if (error || !Array.isArray(data)) return [];
  return data.map((row) => ({
    slug: String(row.slug),
    name: String(row.name),
    description: row.description ? String(row.description) : null,
    image_path: row.image_path ? String(row.image_path) : null,
    parent_slug: row.parent_slug ? String(row.parent_slug) : null,
    product_count: Number(row.product_count ?? 0),
  }));
}

export async function getPublicStorefrontProducts(
  tenantKey: string,
  options?: {
    categorySlug?: string | null;
    search?: string | null;
    previewToken?: string | null;
    limit?: number;
  },
): Promise<PublicStorefrontProduct[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_public_storefront_products", {
    p_key: tenantKey.trim().toLowerCase(),
    p_category_slug: options?.categorySlug || null,
    p_search: options?.search || null,
    p_preview_token_hash: options?.previewToken ? hashPreviewToken(options.previewToken) : null,
    p_limit: options?.limit ?? 48,
  });
  if (error || !Array.isArray(data)) return [];
  return data.map((row) => ({
    slug: String(row.slug),
    name: String(row.name),
    short_description: row.short_description ? String(row.short_description) : null,
    product_type: (row.product_type as "physical" | "digital") ?? "physical",
    brand: row.brand ? String(row.brand) : null,
    category_slug: row.category_slug ? String(row.category_slug) : null,
    category_name: row.category_name ? String(row.category_name) : null,
    price_minor: String(row.price_minor ?? "0"),
    sale_price_minor: row.sale_price_minor !== null ? String(row.sale_price_minor) : null,
    currency: String(row.currency ?? "NGN"),
    is_featured: Boolean(row.is_featured),
    has_variants: Boolean(row.has_variants),
    primary_image_path: row.primary_image_path ? String(row.primary_image_path) : null,
    stock_status: (row.stock_status as "in_stock" | "low_stock" | "out_of_stock") ?? "in_stock",
  }));
}

export async function getPublicStorefrontProductDetail(
  tenantKey: string,
  productSlug: string,
  previewToken?: string | null,
): Promise<PublicStorefrontProductDetail | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_public_storefront_product_detail", {
    p_key: tenantKey.trim().toLowerCase(),
    p_slug: productSlug.trim().toLowerCase(),
    p_preview_token_hash: previewToken ? hashPreviewToken(previewToken) : null,
  });
  if (error || !Array.isArray(data) || data.length === 0) return null;
  const row = data[0] as Record<string, unknown>;
  const rawVariants = Array.isArray(row.variants) ? row.variants : [];
  const rawImages = Array.isArray(row.images) ? row.images : [];
  return {
    slug: String(row.slug),
    name: String(row.name),
    short_description: row.short_description ? String(row.short_description) : null,
    description: row.description ? String(row.description) : null,
    product_type: (row.product_type as "physical" | "digital") ?? "physical",
    brand: row.brand ? String(row.brand) : null,
    sku: row.sku ? String(row.sku) : null,
    category_slug: row.category_slug ? String(row.category_slug) : null,
    category_name: row.category_name ? String(row.category_name) : null,
    price_minor: String(row.price_minor ?? "0"),
    sale_price_minor: row.sale_price_minor !== null ? String(row.sale_price_minor) : null,
    currency: String(row.currency ?? "NGN"),
    weight_grams: row.weight_grams !== null ? Number(row.weight_grams) : null,
    seo_title: row.seo_title ? String(row.seo_title) : null,
    seo_description: row.seo_description ? String(row.seo_description) : null,
    images: rawImages.map((img) => {
      const i = img as Record<string, unknown>;
      return {
        storage_path: String(i.storage_path),
        alt_text: i.alt_text ? String(i.alt_text) : null,
        is_primary: Boolean(i.is_primary),
      };
    }),
    variants: rawVariants.map((v) => {
      const item = v as Record<string, unknown>;
      return {
        title: String(item.title),
        sku: item.sku ? String(item.sku) : null,
        option_values: (item.option_values ?? {}) as Record<string, string>,
        price_minor: String(item.price_minor ?? row.price_minor ?? "0"),
        sale_price_minor:
          item.sale_price_minor !== null && item.sale_price_minor !== undefined
            ? String(item.sale_price_minor)
            : null,
        image_path: item.image_path ? String(item.image_path) : null,
      };
    }),
    stock_status: (row.stock_status as "in_stock" | "low_stock" | "out_of_stock") ?? "in_stock",
  };
}
