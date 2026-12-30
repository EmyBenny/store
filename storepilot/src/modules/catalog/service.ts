import "server-only";
import { isSupabaseConfigured } from "@/config/env";
import { computeStockStatus } from "@/lib/catalog/pricing";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  CategoryRecord,
  DigitalAssetRecord,
  InventoryItemDetail,
  ProductImageRecord,
  ProductListItem,
  ProductRecord,
  ProductVariantRecord,
  StockMovementRecord,
} from "@/types/catalog";

export async function listCategories(
  tenantId: string,
): Promise<{ data: CategoryRecord[]; error: string | null }> {
  if (!isSupabaseConfigured()) return { data: [], error: null };
  const supabase = await createSupabaseServerClient();

  const [catRes, prodRes] = await Promise.all([
    supabase
      .from("categories")
      .select("id, tenant_id, parent_id, name, slug, description, image_path, is_visible, sort_order, created_at, updated_at")
      .eq("tenant_id", tenantId)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("products")
      .select("category_id")
      .eq("tenant_id", tenantId),
  ]);

  if (catRes.error) return { data: [], error: "Could not load categories." };

  const counts: Record<string, number> = {};
  for (const row of prodRes.data ?? []) {
    if (row.category_id) {
      counts[row.category_id] = (counts[row.category_id] ?? 0) + 1;
    }
  }

  return {
    data: (catRes.data ?? []).map((row) => ({
      ...row,
      product_count: counts[row.id] ?? 0,
    })) as CategoryRecord[],
    error: null,
  };
}

export interface ProductQueryOptions {
  search?: string;
  status?: string;
  categoryId?: string;
  sort?: "newest" | "name_asc" | "price_asc" | "price_desc";
}

export async function listProducts(
  tenantId: string,
  options: ProductQueryOptions = {},
): Promise<{ data: ProductListItem[]; error: string | null }> {
  if (!isSupabaseConfigured()) return { data: [], error: null };
  const supabase = await createSupabaseServerClient();

  let query = supabase
    .from("products")
    .select(
      `
      *,
      categories (name),
      product_images (storage_path, is_primary, sort_order),
      product_variants (id),
      inventory_items (quantity_available, low_stock_threshold)
    `,
    )
    .eq("tenant_id", tenantId);

  if (options.status && ["draft", "published", "archived"].includes(options.status)) {
    query = query.eq("status", options.status);
  }
  if (options.categoryId && /^[0-9a-f-]{36}$/i.test(options.categoryId)) {
    query = query.eq("category_id", options.categoryId);
  }
  if (options.search?.trim()) {
    const term = options.search.trim().replace(/[%_,]/g, "");
    if (term) {
      query = query.or(`name.ilike.%${term}%,sku.ilike.%${term}%,brand.ilike.%${term}%`);
    }
  }

  switch (options.sort) {
    case "name_asc":
      query = query.order("name", { ascending: true });
      break;
    case "price_asc":
      query = query.order("price_minor", { ascending: true });
      break;
    case "price_desc":
      query = query.order("price_minor", { ascending: false });
      break;
    default:
      query = query.order("created_at", { ascending: false });
  }

  const { data, error } = await query;
  if (error) return { data: [], error: "Could not load products." };

  const items: ProductListItem[] = (data ?? []).map((raw) => {
    const row = raw as unknown as Record<string, unknown>;
    const cat = row.categories as { name: string } | null;
    const images = (row.product_images ?? []) as Array<{
      storage_path: string;
      is_primary: boolean;
      sort_order: number;
    }>;
    const variants = (row.product_variants ?? []) as Array<{ id: string }>;
    const inv = (row.inventory_items ?? []) as Array<{
      quantity_available: number;
      low_stock_threshold: number;
    }>;

    const sortedImages = [...images].sort(
      (a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order,
    );
    const totalAvailable = inv.reduce((sum, i) => sum + Number(i.quantity_available ?? 0), 0);
    const threshold = inv.reduce(
      (max, i) => Math.max(max, Number(i.low_stock_threshold ?? 5)),
      5,
    );
    const productType = row.product_type as "physical" | "digital";

    return {
      id: String(row.id),
      tenant_id: String(row.tenant_id),
      category_id: row.category_id ? String(row.category_id) : null,
      name: String(row.name),
      slug: String(row.slug),
      short_description: row.short_description ? String(row.short_description) : null,
      description: row.description ? String(row.description) : null,
      sku: row.sku ? String(row.sku) : null,
      barcode: row.barcode ? String(row.barcode) : null,
      product_type: productType,
      brand: row.brand ? String(row.brand) : null,
      cost_price_minor: String(row.cost_price_minor ?? "0"),
      price_minor: String(row.price_minor ?? "0"),
      sale_price_minor: row.sale_price_minor !== null ? String(row.sale_price_minor) : null,
      currency: String(row.currency ?? "NGN"),
      status: row.status as ProductRecord["status"],
      is_visible: Boolean(row.is_visible),
      is_featured: Boolean(row.is_featured),
      has_variants: Boolean(row.has_variants),
      allow_negative_stock: Boolean(row.allow_negative_stock),
      weight_grams: row.weight_grams !== null ? Number(row.weight_grams) : null,
      length_mm: row.length_mm !== null ? Number(row.length_mm) : null,
      width_mm: row.width_mm !== null ? Number(row.width_mm) : null,
      height_mm: row.height_mm !== null ? Number(row.height_mm) : null,
      seo_title: row.seo_title ? String(row.seo_title) : null,
      seo_description: row.seo_description ? String(row.seo_description) : null,
      digital_download_limit:
        row.digital_download_limit !== null ? Number(row.digital_download_limit) : null,
      digital_expiry_days:
        row.digital_expiry_days !== null ? Number(row.digital_expiry_days) : null,
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
      category_name: cat?.name ?? null,
      primary_image_path: sortedImages[0]?.storage_path ?? null,
      total_available: totalAvailable,
      total_low_stock_threshold: threshold,
      variant_count: variants.length,
      stock_status: computeStockStatus(totalAvailable, threshold, productType),
    };
  });

  return { data: items, error: null };
}

export async function getProductEditorData(
  tenantId: string,
  productId: string,
): Promise<{
  product: ProductRecord | null;
  images: ProductImageRecord[];
  variants: ProductVariantRecord[];
  inventory: InventoryItemDetail[];
  digitalAssets: DigitalAssetRecord[];
  error: string | null;
}> {
  if (!isSupabaseConfigured()) {
    return { product: null, images: [], variants: [], inventory: [], digitalAssets: [], error: null };
  }

  const supabase = await createSupabaseServerClient();
  const [prodRes, imgRes, varRes, invRes, assetRes] = await Promise.all([
    supabase
      .from("products")
      .select("*")
      .eq("id", productId)
      .eq("tenant_id", tenantId)
      .maybeSingle(),
    supabase
      .from("product_images")
      .select("id, tenant_id, product_id, storage_path, alt_text, is_primary, sort_order, created_at")
      .eq("product_id", productId)
      .eq("tenant_id", tenantId)
      .order("is_primary", { ascending: false })
      .order("sort_order", { ascending: true }),
    supabase
      .from("product_variants")
      .select("*")
      .eq("product_id", productId)
      .eq("tenant_id", tenantId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("inventory_items")
      .select(
        `
        id, tenant_id, product_id, variant_id, location_id,
        quantity_available, quantity_reserved, quantity_incoming, low_stock_threshold, updated_at,
        inventory_locations (name),
        product_variants (title, sku)
      `,
      )
      .eq("product_id", productId)
      .eq("tenant_id", tenantId),
    supabase
      .from("digital_assets")
      .select(
        "id, tenant_id, product_id, file_name, description, mime_type, file_size_bytes, download_limit, expiry_days, created_at",
      )
      .eq("product_id", productId)
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false }),
  ]);

  if (prodRes.error || !prodRes.data) {
    return {
      product: null,
      images: [],
      variants: [],
      inventory: [],
      digitalAssets: [],
      error: prodRes.error ? "Could not load product." : null,
    };
  }

  const p = prodRes.data as unknown as Record<string, unknown>;
  const product: ProductRecord = {
    id: String(p.id),
    tenant_id: String(p.tenant_id),
    category_id: p.category_id ? String(p.category_id) : null,
    name: String(p.name),
    slug: String(p.slug),
    short_description: p.short_description ? String(p.short_description) : null,
    description: p.description ? String(p.description) : null,
    sku: p.sku ? String(p.sku) : null,
    barcode: p.barcode ? String(p.barcode) : null,
    product_type: p.product_type as ProductRecord["product_type"],
    brand: p.brand ? String(p.brand) : null,
    cost_price_minor: String(p.cost_price_minor ?? "0"),
    price_minor: String(p.price_minor ?? "0"),
    sale_price_minor: p.sale_price_minor !== null ? String(p.sale_price_minor) : null,
    currency: String(p.currency ?? "NGN"),
    status: p.status as ProductRecord["status"],
    is_visible: Boolean(p.is_visible),
    is_featured: Boolean(p.is_featured),
    has_variants: Boolean(p.has_variants),
    allow_negative_stock: Boolean(p.allow_negative_stock),
    weight_grams: p.weight_grams !== null ? Number(p.weight_grams) : null,
    length_mm: p.length_mm !== null ? Number(p.length_mm) : null,
    width_mm: p.width_mm !== null ? Number(p.width_mm) : null,
    height_mm: p.height_mm !== null ? Number(p.height_mm) : null,
    seo_title: p.seo_title ? String(p.seo_title) : null,
    seo_description: p.seo_description ? String(p.seo_description) : null,
    digital_download_limit:
      p.digital_download_limit !== null ? Number(p.digital_download_limit) : null,
    digital_expiry_days: p.digital_expiry_days !== null ? Number(p.digital_expiry_days) : null,
    created_at: String(p.created_at),
    updated_at: String(p.updated_at),
  };

  const variants: ProductVariantRecord[] = (varRes.data ?? []).map((raw) => {
    const v = raw as unknown as Record<string, unknown>;
    return {
      id: String(v.id),
      tenant_id: String(v.tenant_id),
      product_id: String(v.product_id),
      title: String(v.title),
      sku: v.sku ? String(v.sku) : null,
      barcode: v.barcode ? String(v.barcode) : null,
      option_values: (v.option_values ?? {}) as Record<string, string>,
      cost_price_minor: v.cost_price_minor !== null ? String(v.cost_price_minor) : null,
      price_minor: v.price_minor !== null ? String(v.price_minor) : null,
      sale_price_minor: v.sale_price_minor !== null ? String(v.sale_price_minor) : null,
      image_id: v.image_id ? String(v.image_id) : null,
      is_active: Boolean(v.is_active),
      sort_order: Number(v.sort_order ?? 0),
      created_at: String(v.created_at),
      updated_at: String(v.updated_at),
    };
  });

  const inventory: InventoryItemDetail[] = (invRes.data ?? []).map((raw) => {
    const i = raw as unknown as Record<string, unknown>;
    const loc = i.inventory_locations as { name: string } | null;
    const vr = i.product_variants as { title: string; sku: string | null } | null;
    const available = Number(i.quantity_available ?? 0);
    const threshold = Number(i.low_stock_threshold ?? 5);
    return {
      id: String(i.id),
      tenant_id: String(i.tenant_id),
      product_id: String(i.product_id),
      variant_id: i.variant_id ? String(i.variant_id) : null,
      location_id: String(i.location_id),
      location_name: loc?.name ?? "Main Warehouse",
      product_name: product.name,
      product_type: product.product_type,
      product_sku: product.sku,
      variant_title: vr?.title ?? null,
      variant_sku: vr?.sku ?? null,
      currency: product.currency,
      cost_price_minor: product.cost_price_minor,
      quantity_available: available,
      quantity_reserved: Number(i.quantity_reserved ?? 0),
      quantity_incoming: Number(i.quantity_incoming ?? 0),
      low_stock_threshold: threshold,
      stock_status: computeStockStatus(available, threshold, product.product_type),
      updated_at: String(i.updated_at),
    };
  });

  return {
    product,
    images: (imgRes.data ?? []) as ProductImageRecord[],
    variants,
    inventory,
    digitalAssets: (assetRes.data ?? []) as DigitalAssetRecord[],
    error: null,
  };
}

export async function listInventoryOverview(
  tenantId: string,
): Promise<{
  items: InventoryItemDetail[];
  movements: StockMovementRecord[];
  error: string | null;
}> {
  if (!isSupabaseConfigured()) return { items: [], movements: [], error: null };
  const supabase = await createSupabaseServerClient();

  const [invRes, movRes] = await Promise.all([
    supabase
      .from("inventory_items")
      .select(
        `
        id, tenant_id, product_id, variant_id, location_id,
        quantity_available, quantity_reserved, quantity_incoming, low_stock_threshold, updated_at,
        inventory_locations (name),
        products (name, product_type, sku, currency, cost_price_minor),
        product_variants (title, sku, cost_price_minor)
      `,
      )
      .eq("tenant_id", tenantId)
      .order("updated_at", { ascending: false }),
    supabase
      .from("stock_movements")
      .select(
        `
        id, inventory_item_id, product_id, movement_type, quantity_delta,
        quantity_before, quantity_after, unit_cost_minor, reason, created_at,
        products (name),
        product_variants (title)
      `,
      )
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  if (invRes.error) {
    return { items: [], movements: [], error: "Could not load inventory records." };
  }

  const items: InventoryItemDetail[] = (invRes.data ?? []).map((raw) => {
    const i = raw as unknown as Record<string, unknown>;
    const loc = i.inventory_locations as { name: string } | null;
    const prod = i.products as {
      name: string;
      product_type: "physical" | "digital";
      sku: string | null;
      currency: string;
      cost_price_minor: string | number;
    } | null;
    const vr = i.product_variants as {
      title: string;
      sku: string | null;
      cost_price_minor: string | number | null;
    } | null;

    const available = Number(i.quantity_available ?? 0);
    const threshold = Number(i.low_stock_threshold ?? 5);
    const productType = prod?.product_type ?? "physical";

    return {
      id: String(i.id),
      tenant_id: String(i.tenant_id),
      product_id: String(i.product_id),
      variant_id: i.variant_id ? String(i.variant_id) : null,
      location_id: String(i.location_id),
      location_name: loc?.name ?? "Main Warehouse",
      product_name: prod?.name ?? "Unknown product",
      product_type: productType,
      product_sku: prod?.sku ?? null,
      variant_title: vr?.title ?? null,
      variant_sku: vr?.sku ?? null,
      currency: prod?.currency ?? "NGN",
      cost_price_minor: String(vr?.cost_price_minor ?? prod?.cost_price_minor ?? "0"),
      quantity_available: available,
      quantity_reserved: Number(i.quantity_reserved ?? 0),
      quantity_incoming: Number(i.quantity_incoming ?? 0),
      low_stock_threshold: threshold,
      stock_status: computeStockStatus(available, threshold, productType),
      updated_at: String(i.updated_at),
    };
  });

  const movements: StockMovementRecord[] = (movRes.data ?? []).map((raw) => {
    const m = raw as unknown as Record<string, unknown>;
    const prod = m.products as { name: string } | null;
    const vr = m.product_variants as { title: string } | null;
    return {
      id: String(m.id),
      inventory_item_id: String(m.inventory_item_id),
      product_id: String(m.product_id),
      product_name: prod?.name ?? "Product",
      variant_title: vr?.title ?? null,
      movement_type: m.movement_type as StockMovementRecord["movement_type"],
      quantity_delta: Number(m.quantity_delta ?? 0),
      quantity_before: Number(m.quantity_before ?? 0),
      quantity_after: Number(m.quantity_after ?? 0),
      unit_cost_minor: m.unit_cost_minor !== null ? String(m.unit_cost_minor) : null,
      reason: m.reason ? String(m.reason) : null,
      created_at: String(m.created_at),
    };
  });

  return { items, movements, error: null };
}
