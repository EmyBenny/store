"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/config/env";
import {
  generateVariantCombinations,
  parseMajorToMinor,
  slugifyCatalogLabel,
  type VariantOptionGroup,
} from "@/lib/catalog/pricing";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  ALLOWED_DIGITAL_EXTENSIONS,
  ALLOWED_PRODUCT_IMAGE_TYPES,
  MAX_DIGITAL_ASSET_BYTES,
  MAX_IMAGES_PER_PRODUCT,
  MAX_PRODUCT_IMAGE_BYTES,
  adjustStockSchema,
  categorySchema,
  productSchema,
  variantSchema,
} from "@/modules/catalog/schemas";
import type { ActionResult } from "@/types/auth";
import type { TenantRole } from "@/types/database";

const IMG_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

async function requireCatalogRole(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  tenantId: string,
  allowed: readonly TenantRole[] = ["owner", "admin", "manager"],
): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("tenant_memberships")
    .select("role")
    .eq("tenant_id", tenantId)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();
  if (!data || !allowed.includes(data.role as TenantRole)) return null;
  return user.id;
}

function parseOptionalInt(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  if (!/^\d+$/.test(t)) return null;
  return Number.parseInt(t, 10);
}

/* -------------------------------------------------------------------------- */
/*                                 Categories                                 */
/* -------------------------------------------------------------------------- */

export async function saveCategoryAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const rawName = String(formData.get("name") ?? "");
  const rawSlug = String(formData.get("slug") ?? "") || slugifyCatalogLabel(rawName, 96);

  const parsed = categorySchema.safeParse({
    tenantId: formData.get("tenantId"),
    categoryId: formData.get("categoryId") ?? "",
    parentId: formData.get("parentId") ?? "",
    name: rawName,
    slug: rawSlug,
    description: formData.get("description") ?? "",
    isVisible: formData.get("isVisible") !== "off",
    sortOrder: formData.get("sortOrder") ?? 0,
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createSupabaseServerClient();
  const userId = await requireCatalogRole(supabase, parsed.data.tenantId);
  if (!userId) return { ok: false, message: "You do not have permission to manage categories." };

  const payload = {
    tenant_id: parsed.data.tenantId,
    parent_id: parsed.data.parentId || null,
    name: parsed.data.name,
    slug: parsed.data.slug,
    description: parsed.data.description || null,
    is_visible: parsed.data.isVisible,
    sort_order: parsed.data.sortOrder,
  };

  if (parsed.data.categoryId) {
    if (parsed.data.parentId === parsed.data.categoryId) {
      return { ok: false, message: "A category cannot be its own parent." };
    }
    const { error } = await supabase
      .from("categories")
      .update(payload)
      .eq("id", parsed.data.categoryId)
      .eq("tenant_id", parsed.data.tenantId);
    if (error) {
      return {
        ok: false,
        message: error.code === "23505" ? "A category with this slug already exists." : "Could not update category.",
      };
    }
    await supabase.rpc("record_tenant_audit_event", {
      p_tenant_id: parsed.data.tenantId,
      p_action: "category.updated",
      p_resource_type: "category",
      p_resource_id: parsed.data.categoryId,
      p_after_json: { name: parsed.data.name, slug: parsed.data.slug },
    });
  } else {
    const { data, error } = await supabase
      .from("categories")
      .insert(payload)
      .select("id")
      .single();
    if (error || !data) {
      return {
        ok: false,
        message: error?.code === "23505" ? "A category with this slug already exists." : "Could not create category.",
      };
    }
    await supabase.rpc("record_tenant_audit_event", {
      p_tenant_id: parsed.data.tenantId,
      p_action: "category.created",
      p_resource_type: "category",
      p_resource_id: data.id,
      p_after_json: { name: parsed.data.name, slug: parsed.data.slug },
    });
  }

  revalidatePath("/dashboard/categories");
  revalidatePath("/dashboard/products");
  return { ok: true, message: parsed.data.categoryId ? "Category updated." : "Category created." };
}

export async function deleteCategoryAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const tenantId = String(formData.get("tenantId") ?? "");
  const categoryId = String(formData.get("categoryId") ?? "");

  const supabase = await createSupabaseServerClient();
  const userId = await requireCatalogRole(supabase, tenantId);
  if (!userId) return { ok: false, message: "You do not have permission to delete categories." };

  const { data: cat } = await supabase
    .from("categories")
    .select("image_path")
    .eq("id", categoryId)
    .eq("tenant_id", tenantId)
    .maybeSingle();

  const { error } = await supabase
    .from("categories")
    .delete()
    .eq("id", categoryId)
    .eq("tenant_id", tenantId);

  if (error) return { ok: false, message: "Could not delete category." };

  if (cat?.image_path) {
    await supabase.storage.from("store-public").remove([cat.image_path]);
  }

  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: tenantId,
    p_action: "category.deleted",
    p_resource_type: "category",
    p_resource_id: categoryId,
    p_after_json: {},
  });

  revalidatePath("/dashboard/categories");
  revalidatePath("/dashboard/products");
  return { ok: true, message: "Category deleted." };
}

export async function uploadCategoryImageAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const tenantId = String(formData.get("tenantId") ?? "");
  const categoryId = String(formData.get("categoryId") ?? "");
  const file = formData.get("image");

  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose an image file." };
  if (!ALLOWED_PRODUCT_IMAGE_TYPES.has(file.type)) {
    return { ok: false, message: "Only JPEG, PNG, WebP, and AVIF images are allowed." };
  }
  if (file.size > MAX_PRODUCT_IMAGE_BYTES) return { ok: false, message: "Image must be 5 MB or smaller." };

  const supabase = await createSupabaseServerClient();
  const userId = await requireCatalogRole(supabase, tenantId);
  if (!userId) return { ok: false, message: "Not authorized." };

  const { data: cat } = await supabase
    .from("categories")
    .select("image_path")
    .eq("id", categoryId)
    .eq("tenant_id", tenantId)
    .maybeSingle();

  const objectPath = `${tenantId}/categories/${crypto.randomUUID()}.${IMG_EXT[file.type] ?? "jpg"}`;
  const { error: uploadErr } = await supabase.storage
    .from("store-public")
    .upload(objectPath, Buffer.from(await file.arrayBuffer()), {
      contentType: file.type,
      cacheControl: "3600",
      upsert: false,
    });

  if (uploadErr) return { ok: false, message: "Category image upload failed." };

  const { error } = await supabase
    .from("categories")
    .update({ image_path: objectPath })
    .eq("id", categoryId)
    .eq("tenant_id", tenantId);

  if (error) {
    await supabase.storage.from("store-public").remove([objectPath]);
    return { ok: false, message: "Could not link category image." };
  }

  if (cat?.image_path) {
    await supabase.storage.from("store-public").remove([cat.image_path]);
  }

  revalidatePath("/dashboard/categories");
  return { ok: true, message: "Category image uploaded." };
}

/* -------------------------------------------------------------------------- */
/*                                  Products                                  */
/* -------------------------------------------------------------------------- */

export async function saveProductAction(
  _prev: ActionResult<{ productId: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ productId: string }>> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };

  const rawName = String(formData.get("name") ?? "");
  const rawSlug = String(formData.get("slug") ?? "").trim() || slugifyCatalogLabel(rawName, 130);

  const parsed = productSchema.safeParse({
    tenantId: formData.get("tenantId"),
    productId: formData.get("productId") ?? "",
    categoryId: formData.get("categoryId") ?? "",
    name: rawName,
    slug: rawSlug,
    shortDescription: formData.get("shortDescription") ?? "",
    description: formData.get("description") ?? "",
    sku: formData.get("sku") ?? "",
    barcode: formData.get("barcode") ?? "",
    productType: formData.get("productType") ?? "physical",
    brand: formData.get("brand") ?? "",
    costPrice: formData.get("costPrice") ?? "0",
    sellingPrice: formData.get("sellingPrice") ?? "",
    salePrice: formData.get("salePrice") ?? "",
    currency: formData.get("currency") ?? "NGN",
    status: formData.get("status") ?? "draft",
    isVisible: formData.get("isVisible") === "on",
    isFeatured: formData.get("isFeatured") === "on",
    allowNegativeStock: formData.get("allowNegativeStock") === "on",
    initialStock: formData.get("initialStock") ?? 0,
    lowStockThreshold: formData.get("lowStockThreshold") ?? 5,
    weightGrams: formData.get("weightGrams") ?? "",
    lengthMm: formData.get("lengthMm") ?? "",
    widthMm: formData.get("widthMm") ?? "",
    heightMm: formData.get("heightMm") ?? "",
    seoTitle: formData.get("seoTitle") ?? "",
    seoDescription: formData.get("seoDescription") ?? "",
    digitalDownloadLimit: formData.get("digitalDownloadLimit") ?? "",
    digitalExpiryDays: formData.get("digitalExpiryDays") ?? "",
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const priceMinor = parseMajorToMinor(parsed.data.sellingPrice);
  const costMinor = parsed.data.costPrice.trim() ? parseMajorToMinor(parsed.data.costPrice) : 0n;
  const saleMinor = parsed.data.salePrice.trim() ? parseMajorToMinor(parsed.data.salePrice) : null;

  if (priceMinor === null || costMinor === null || (parsed.data.salePrice.trim() && saleMinor === null)) {
    return { ok: false, message: "Enter valid monetary amounts (up to 2 decimal places)." };
  }

  const supabase = await createSupabaseServerClient();
  const userId = await requireCatalogRole(supabase, parsed.data.tenantId);
  if (!userId) return { ok: false, message: "You do not have permission to edit products." };

  const payload = {
    tenant_id: parsed.data.tenantId,
    category_id: parsed.data.categoryId || null,
    name: parsed.data.name,
    slug: parsed.data.slug,
    short_description: parsed.data.shortDescription || null,
    description: parsed.data.description || null,
    sku: parsed.data.sku || null,
    barcode: parsed.data.barcode || null,
    product_type: parsed.data.productType,
    brand: parsed.data.brand || null,
    cost_price_minor: costMinor.toString(),
    price_minor: priceMinor.toString(),
    sale_price_minor: saleMinor !== null ? saleMinor.toString() : null,
    currency: parsed.data.currency,
    status: parsed.data.status,
    is_visible: parsed.data.isVisible,
    is_featured: parsed.data.isFeatured,
    allow_negative_stock: parsed.data.allowNegativeStock,
    weight_grams: parseOptionalInt(parsed.data.weightGrams),
    length_mm: parseOptionalInt(parsed.data.lengthMm),
    width_mm: parseOptionalInt(parsed.data.widthMm),
    height_mm: parseOptionalInt(parsed.data.heightMm),
    seo_title: parsed.data.seoTitle || null,
    seo_description: parsed.data.seoDescription || null,
    digital_download_limit: parseOptionalInt(parsed.data.digitalDownloadLimit),
    digital_expiry_days: parseOptionalInt(parsed.data.digitalExpiryDays),
  };

  if (parsed.data.productId) {
    const { error } = await supabase
      .from("products")
      .update(payload)
      .eq("id", parsed.data.productId)
      .eq("tenant_id", parsed.data.tenantId);

    if (error) {
      return {
        ok: false,
        message:
          error.code === "23505"
            ? "A product with that slug or SKU already exists in this business."
            : "Could not save product changes.",
      };
    }

    await supabase.rpc("record_tenant_audit_event", {
      p_tenant_id: parsed.data.tenantId,
      p_action: "product.updated",
      p_resource_type: "product",
      p_resource_id: parsed.data.productId,
      p_after_json: { name: parsed.data.name, status: parsed.data.status },
    });

    revalidatePath("/dashboard/products");
    revalidatePath(`/dashboard/products/${parsed.data.productId}`);
    return {
      ok: true,
      message: "Product saved.",
      data: { productId: parsed.data.productId },
    };
  }

  const { data: created, error } = await supabase
    .from("products")
    .insert({ ...payload, created_by: userId })
    .select("id")
    .single();

  if (error || !created) {
    return {
      ok: false,
      message:
        error?.code === "23505"
          ? "A product with that slug or SKU already exists in this business."
          : "Could not create product.",
    };
  }

  // Provision default inventory location & initial stock record for physical products.
  const { data: locId } = await supabase.rpc("ensure_default_inventory_location", {
    p_tenant_id: parsed.data.tenantId,
  });

  if (locId && parsed.data.productType === "physical") {
    const { data: invItem } = await supabase
      .from("inventory_items")
      .insert({
        tenant_id: parsed.data.tenantId,
        product_id: created.id,
        location_id: locId,
        quantity_available: 0,
        quantity_reserved: 0,
        quantity_incoming: 0,
        low_stock_threshold: parsed.data.lowStockThreshold,
      })
      .select("id")
      .single();

    if (invItem && parsed.data.initialStock > 0) {
      await supabase.rpc("adjust_inventory_stock", {
        p_inventory_item_id: invItem.id,
        p_movement_type: "initial",
        p_quantity_delta: parsed.data.initialStock,
        p_reason: "Initial stock on product creation",
        p_unit_cost_minor: costMinor.toString(),
      });
    }
  }

  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: parsed.data.tenantId,
    p_action: "product.created",
    p_resource_type: "product",
    p_resource_id: created.id,
    p_after_json: { name: parsed.data.name, status: parsed.data.status },
  });

  revalidatePath("/dashboard/products");
  revalidatePath("/dashboard/inventory");
  redirect(`/dashboard/products/${created.id}`);
}

export async function updateProductStatusAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const tenantId = String(formData.get("tenantId") ?? "");
  const productId = String(formData.get("productId") ?? "");
  const status = String(formData.get("status") ?? "");

  if (!["draft", "published", "archived"].includes(status)) {
    return { ok: false, message: "Invalid product status." };
  }

  const supabase = await createSupabaseServerClient();
  const userId = await requireCatalogRole(supabase, tenantId);
  if (!userId) return { ok: false, message: "Not authorized." };

  const { error } = await supabase
    .from("products")
    .update({ status })
    .eq("id", productId)
    .eq("tenant_id", tenantId);

  if (error) return { ok: false, message: "Could not update product status." };

  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: tenantId,
    p_action: status === "archived" ? "product.archived" : "product.updated",
    p_resource_type: "product",
    p_resource_id: productId,
    p_after_json: { status },
  });

  revalidatePath("/dashboard/products");
  return { ok: true, message: `Product marked as ${status}.` };
}

export async function bulkUpdateProductStatusAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const tenantId = String(formData.get("tenantId") ?? "");
  const status = String(formData.get("status") ?? "");
  const ids = formData.getAll("productIds").map(String).filter((id) => /^[0-9a-f-]{36}$/i.test(id));

  if (ids.length === 0) return { ok: false, message: "Select at least one product." };
  if (!["draft", "published", "archived"].includes(status)) {
    return { ok: false, message: "Invalid status." };
  }

  const supabase = await createSupabaseServerClient();
  const userId = await requireCatalogRole(supabase, tenantId);
  if (!userId) return { ok: false, message: "Not authorized." };

  const { error } = await supabase
    .from("products")
    .update({ status })
    .eq("tenant_id", tenantId)
    .in("id", ids);

  if (error) return { ok: false, message: "Could not update selected products." };

  revalidatePath("/dashboard/products");
  return { ok: true, message: `Updated ${ids.length} product(s) to ${status}.` };
}

export async function deleteProductAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const tenantId = String(formData.get("tenantId") ?? "");
  const productId = String(formData.get("productId") ?? "");

  const supabase = await createSupabaseServerClient();
  const userId = await requireCatalogRole(supabase, tenantId, ["owner", "admin"]);
  if (!userId) return { ok: false, message: "Only owners and admins can permanently delete products." };

  const [{ data: images }, { data: assets }] = await Promise.all([
    supabase.from("product_images").select("storage_path").eq("product_id", productId).eq("tenant_id", tenantId),
    supabase.from("digital_assets").select("storage_path").eq("product_id", productId).eq("tenant_id", tenantId),
  ]);

  const { error } = await supabase
    .from("products")
    .delete()
    .eq("id", productId)
    .eq("tenant_id", tenantId);

  if (error) return { ok: false, message: "Could not delete product." };

  if (images && images.length > 0) {
    await supabase.storage.from("store-public").remove(images.map((i) => i.storage_path));
  }
  if (assets && assets.length > 0) {
    await supabase.storage.from("store-private").remove(assets.map((a) => a.storage_path));
  }

  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: tenantId,
    p_action: "product.deleted",
    p_resource_type: "product",
    p_resource_id: productId,
    p_after_json: {},
  });

  revalidatePath("/dashboard/products");
  revalidatePath("/dashboard/inventory");
  return { ok: true, message: "Product deleted." };
}

export async function duplicateProductAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const tenantId = String(formData.get("tenantId") ?? "");
  const productId = String(formData.get("productId") ?? "");

  const supabase = await createSupabaseServerClient();
  const userId = await requireCatalogRole(supabase, tenantId);
  if (!userId) return { ok: false, message: "Not authorized." };

  const { data: source } = await supabase
    .from("products")
    .select("*")
    .eq("id", productId)
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (!source) return { ok: false, message: "Product not found." };

  const suffix = crypto.randomBytes(2).toString("hex");
  const { data: copy, error } = await supabase
    .from("products")
    .insert({
      tenant_id: tenantId,
      category_id: source.category_id,
      name: `${source.name} (Copy)`,
      slug: `${source.slug.slice(0, 120)}-${suffix}`,
      short_description: source.short_description,
      description: source.description,
      sku: null,
      barcode: null,
      product_type: source.product_type,
      brand: source.brand,
      cost_price_minor: source.cost_price_minor,
      price_minor: source.price_minor,
      sale_price_minor: source.sale_price_minor,
      currency: source.currency,
      status: "draft",
      is_visible: source.is_visible,
      is_featured: false,
      allow_negative_stock: source.allow_negative_stock,
      weight_grams: source.weight_grams,
      length_mm: source.length_mm,
      width_mm: source.width_mm,
      height_mm: source.height_mm,
      seo_title: source.seo_title,
      seo_description: source.seo_description,
      digital_download_limit: source.digital_download_limit,
      digital_expiry_days: source.digital_expiry_days,
      created_by: userId,
    })
    .select("id")
    .single();

  if (error || !copy) return { ok: false, message: "Could not duplicate product." };

  const { data: locId } = await supabase.rpc("ensure_default_inventory_location", {
    p_tenant_id: tenantId,
  });
  if (locId && source.product_type === "physical") {
    await supabase.from("inventory_items").insert({
      tenant_id: tenantId,
      product_id: copy.id,
      location_id: locId,
      quantity_available: 0,
      low_stock_threshold: 5,
    });
  }

  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: tenantId,
    p_action: "product.duplicated",
    p_resource_type: "product",
    p_resource_id: copy.id,
    p_after_json: { source_product_id: productId },
  });

  revalidatePath("/dashboard/products");
  return { ok: true, message: "Product duplicated as draft." };
}

/* -------------------------------------------------------------------------- */
/*                               Product Images                               */
/* -------------------------------------------------------------------------- */

export async function uploadProductImageAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const tenantId = String(formData.get("tenantId") ?? "");
  const productId = String(formData.get("productId") ?? "");
  const altText = String(formData.get("altText") ?? "").trim().slice(0, 200);
  const files = formData.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);

  if (files.length === 0) return { ok: false, message: "Select at least one image." };

  const supabase = await createSupabaseServerClient();
  const userId = await requireCatalogRole(supabase, tenantId);
  if (!userId) return { ok: false, message: "Not authorized." };

  const { data: existingImages } = await supabase
    .from("product_images")
    .select("id, is_primary, sort_order")
    .eq("product_id", productId)
    .eq("tenant_id", tenantId);

  const existingCount = existingImages?.length ?? 0;
  if (existingCount + files.length > MAX_IMAGES_PER_PRODUCT) {
    return {
      ok: false,
      message: `Each product supports up to ${MAX_IMAGES_PER_PRODUCT} images (you already have ${existingCount}).`,
    };
  }

  let hasPrimary = Boolean(existingImages?.some((i) => i.is_primary));
  let nextOrder = existingCount;
  let uploadedCount = 0;

  for (const file of files) {
    if (!ALLOWED_PRODUCT_IMAGE_TYPES.has(file.type) || file.size > MAX_PRODUCT_IMAGE_BYTES) {
      continue;
    }
    const path = `${tenantId}/products/${productId}/${crypto.randomUUID()}.${IMG_EXT[file.type] ?? "jpg"}`;
    const { error: uploadErr } = await supabase.storage
      .from("store-public")
      .upload(path, Buffer.from(await file.arrayBuffer()), {
        contentType: file.type,
        cacheControl: "3600",
        upsert: false,
      });
    if (uploadErr) continue;

    const { error: dbErr } = await supabase.from("product_images").insert({
      tenant_id: tenantId,
      product_id: productId,
      storage_path: path,
      alt_text: altText || null,
      is_primary: !hasPrimary,
      sort_order: nextOrder,
    });
    if (dbErr) {
      await supabase.storage.from("store-public").remove([path]);
      continue;
    }
    hasPrimary = true;
    nextOrder += 1;
    uploadedCount += 1;
  }

  if (uploadedCount === 0) {
    return {
      ok: false,
      message: "No valid images uploaded. Use JPEG, PNG, WebP, or AVIF files up to 5 MB each.",
    };
  }

  revalidatePath(`/dashboard/products/${productId}`);
  revalidatePath("/dashboard/products");
  return { ok: true, message: `Uploaded ${uploadedCount} image(s).` };
}

export async function setPrimaryProductImageAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const tenantId = String(formData.get("tenantId") ?? "");
  const productId = String(formData.get("productId") ?? "");
  const imageId = String(formData.get("imageId") ?? "");

  const supabase = await createSupabaseServerClient();
  const userId = await requireCatalogRole(supabase, tenantId);
  if (!userId) return { ok: false, message: "Not authorized." };

  await supabase
    .from("product_images")
    .update({ is_primary: false })
    .eq("product_id", productId)
    .eq("tenant_id", tenantId);

  const { error } = await supabase
    .from("product_images")
    .update({ is_primary: true })
    .eq("id", imageId)
    .eq("product_id", productId)
    .eq("tenant_id", tenantId);

  if (error) return { ok: false, message: "Could not set primary image." };
  revalidatePath(`/dashboard/products/${productId}`);
  return { ok: true, message: "Main image updated." };
}

export async function moveProductImageOrderAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const tenantId = String(formData.get("tenantId") ?? "");
  const productId = String(formData.get("productId") ?? "");
  const imageId = String(formData.get("imageId") ?? "");
  const direction = formData.get("direction") === "up" ? -1 : 1;

  const supabase = await createSupabaseServerClient();
  const userId = await requireCatalogRole(supabase, tenantId);
  if (!userId) return { ok: false, message: "Not authorized." };

  const { data: imgs } = await supabase
    .from("product_images")
    .select("id, sort_order")
    .eq("product_id", productId)
    .eq("tenant_id", tenantId)
    .order("sort_order", { ascending: true });

  if (!imgs || imgs.length < 2) return { ok: true };
  const idx = imgs.findIndex((i) => i.id === imageId);
  const swapIdx = idx + direction;
  if (idx < 0 || swapIdx < 0 || swapIdx >= imgs.length) return { ok: true };

  const reordered = [...imgs];
  const [moved] = reordered.splice(idx, 1);
  if (!moved) return { ok: true };
  reordered.splice(swapIdx, 0, moved);

  await Promise.all(
    reordered.map((img, order) =>
      supabase
        .from("product_images")
        .update({ sort_order: order })
        .eq("id", img.id)
        .eq("tenant_id", tenantId),
    ),
  );

  revalidatePath(`/dashboard/products/${productId}`);
  return { ok: true };
}

export async function deleteProductImageAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const tenantId = String(formData.get("tenantId") ?? "");
  const productId = String(formData.get("productId") ?? "");
  const imageId = String(formData.get("imageId") ?? "");

  const supabase = await createSupabaseServerClient();
  const userId = await requireCatalogRole(supabase, tenantId);
  if (!userId) return { ok: false, message: "Not authorized." };

  const { data: img } = await supabase
    .from("product_images")
    .select("storage_path, is_primary")
    .eq("id", imageId)
    .eq("product_id", productId)
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (!img) return { ok: false, message: "Image not found." };

  const { error } = await supabase
    .from("product_images")
    .delete()
    .eq("id", imageId)
    .eq("tenant_id", tenantId);
  if (error) return { ok: false, message: "Could not delete image." };

  await supabase.storage.from("store-public").remove([img.storage_path]);

  if (img.is_primary) {
    const { data: next } = await supabase
      .from("product_images")
      .select("id")
      .eq("product_id", productId)
      .eq("tenant_id", tenantId)
      .order("sort_order", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (next) {
      await supabase
        .from("product_images")
        .update({ is_primary: true })
        .eq("id", next.id)
        .eq("tenant_id", tenantId);
    }
  }

  revalidatePath(`/dashboard/products/${productId}`);
  return { ok: true, message: "Image deleted." };
}

/* -------------------------------------------------------------------------- */
/*                                  Variants                                  */
/* -------------------------------------------------------------------------- */

export async function saveVariantAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const parsed = variantSchema.safeParse({
    tenantId: formData.get("tenantId"),
    productId: formData.get("productId"),
    variantId: formData.get("variantId") ?? "",
    title: formData.get("title"),
    sku: formData.get("sku") ?? "",
    barcode: formData.get("barcode") ?? "",
    costPrice: formData.get("costPrice") ?? "",
    sellingPrice: formData.get("sellingPrice") ?? "",
    salePrice: formData.get("salePrice") ?? "",
    initialStock: formData.get("initialStock") ?? 0,
    imageId: formData.get("imageId") ?? "",
    isActive: formData.get("isActive") !== "off",
  });

  if (!parsed.success) {
    return { ok: false, message: "Check variant details and try again." };
  }

  const supabase = await createSupabaseServerClient();
  const userId = await requireCatalogRole(supabase, parsed.data.tenantId);
  if (!userId) return { ok: false, message: "Not authorized." };

  const priceMinor = parsed.data.sellingPrice.trim()
    ? parseMajorToMinor(parsed.data.sellingPrice)
    : null;
  const costMinor = parsed.data.costPrice.trim() ? parseMajorToMinor(parsed.data.costPrice) : null;
  const saleMinor = parsed.data.salePrice.trim() ? parseMajorToMinor(parsed.data.salePrice) : null;

  if (parsed.data.variantId) {
    const { error } = await supabase
      .from("product_variants")
      .update({
        title: parsed.data.title,
        sku: parsed.data.sku || null,
        barcode: parsed.data.barcode || null,
        cost_price_minor: costMinor !== null ? costMinor.toString() : null,
        price_minor: priceMinor !== null ? priceMinor.toString() : null,
        sale_price_minor: saleMinor !== null ? saleMinor.toString() : null,
        image_id: parsed.data.imageId || null,
        is_active: parsed.data.isActive,
      })
      .eq("id", parsed.data.variantId)
      .eq("tenant_id", parsed.data.tenantId);
    if (error) {
      return {
        ok: false,
        message: error.code === "23505" ? "Duplicate SKU for this business." : "Could not update variant.",
      };
    }
  } else {
    const { data: inserted, error } = await supabase
      .from("product_variants")
      .insert({
        tenant_id: parsed.data.tenantId,
        product_id: parsed.data.productId,
        title: parsed.data.title,
        sku: parsed.data.sku || null,
        barcode: parsed.data.barcode || null,
        cost_price_minor: costMinor !== null ? costMinor.toString() : null,
        price_minor: priceMinor !== null ? priceMinor.toString() : null,
        sale_price_minor: saleMinor !== null ? saleMinor.toString() : null,
        image_id: parsed.data.imageId || null,
        is_active: parsed.data.isActive,
      })
      .select("id")
      .single();

    if (error || !inserted) {
      return {
        ok: false,
        message: error?.code === "23505" ? "Duplicate SKU for this business." : "Could not add variant.",
      };
    }

    await supabase
      .from("products")
      .update({ has_variants: true })
      .eq("id", parsed.data.productId)
      .eq("tenant_id", parsed.data.tenantId);

    const { data: locId } = await supabase.rpc("ensure_default_inventory_location", {
      p_tenant_id: parsed.data.tenantId,
    });
    if (locId) {
      const { data: invItem } = await supabase
        .from("inventory_items")
        .insert({
          tenant_id: parsed.data.tenantId,
          product_id: parsed.data.productId,
          variant_id: inserted.id,
          location_id: locId,
          quantity_available: 0,
          low_stock_threshold: 5,
        })
        .select("id")
        .single();
      if (invItem && parsed.data.initialStock > 0) {
        await supabase.rpc("adjust_inventory_stock", {
          p_inventory_item_id: invItem.id,
          p_movement_type: "initial",
          p_quantity_delta: parsed.data.initialStock,
          p_reason: `Initial stock for variant ${parsed.data.title}`,
        });
      }
    }
  }

  revalidatePath(`/dashboard/products/${parsed.data.productId}`);
  revalidatePath("/dashboard/inventory");
  return { ok: true, message: "Variant saved." };
}

export async function generateVariantsAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const tenantId = String(formData.get("tenantId") ?? "");
  const productId = String(formData.get("productId") ?? "");
  const option1Name = String(formData.get("option1Name") ?? "");
  const option1Values = String(formData.get("option1Values") ?? "").split(",");
  const option2Name = String(formData.get("option2Name") ?? "");
  const option2Values = String(formData.get("option2Values") ?? "").split(",");

  const groups: VariantOptionGroup[] = [
    { name: option1Name, values: option1Values },
    { name: option2Name, values: option2Values },
  ];
  const combos = generateVariantCombinations(groups, 50);
  if (combos.length === 0) {
    return { ok: false, message: "Enter at least one option name and comma-separated values." };
  }

  const supabase = await createSupabaseServerClient();
  const userId = await requireCatalogRole(supabase, tenantId);
  if (!userId) return { ok: false, message: "Not authorized." };

  const { data: locId } = await supabase.rpc("ensure_default_inventory_location", {
    p_tenant_id: tenantId,
  });

  let createdCount = 0;
  for (const combo of combos) {
    const { data: v, error } = await supabase
      .from("product_variants")
      .insert({
        tenant_id: tenantId,
        product_id: productId,
        title: combo.title,
        option_values: combo.optionValues,
        is_active: true,
        sort_order: createdCount,
      })
      .select("id")
      .single();
    if (!error && v) {
      createdCount += 1;
      if (locId) {
        await supabase.from("inventory_items").insert({
          tenant_id: tenantId,
          product_id: productId,
          variant_id: v.id,
          location_id: locId,
          quantity_available: 0,
          low_stock_threshold: 5,
        });
      }
    }
  }

  if (createdCount > 0) {
    await supabase
      .from("products")
      .update({ has_variants: true })
      .eq("id", productId)
      .eq("tenant_id", tenantId);
  }

  revalidatePath(`/dashboard/products/${productId}`);
  revalidatePath("/dashboard/inventory");
  return { ok: true, message: `Generated ${createdCount} variant combination(s).` };
}

export async function deleteVariantAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const tenantId = String(formData.get("tenantId") ?? "");
  const productId = String(formData.get("productId") ?? "");
  const variantId = String(formData.get("variantId") ?? "");

  const supabase = await createSupabaseServerClient();
  const userId = await requireCatalogRole(supabase, tenantId);
  if (!userId) return { ok: false, message: "Not authorized." };

  const { error } = await supabase
    .from("product_variants")
    .delete()
    .eq("id", variantId)
    .eq("tenant_id", tenantId);
  if (error) return { ok: false, message: "Could not delete variant." };

  revalidatePath(`/dashboard/products/${productId}`);
  revalidatePath("/dashboard/inventory");
  return { ok: true, message: "Variant removed." };
}

/* -------------------------------------------------------------------------- */
/*                                 Inventory                                  */
/* -------------------------------------------------------------------------- */

export async function adjustInventoryStockAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const parsed = adjustStockSchema.safeParse({
    inventoryItemId: formData.get("inventoryItemId"),
    movementType: formData.get("movementType"),
    quantityDelta: formData.get("quantityDelta"),
    reason: formData.get("reason") ?? "",
  });

  if (!parsed.success) {
    return { ok: false, message: "Enter a valid non-zero stock adjustment." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("adjust_inventory_stock", {
    p_inventory_item_id: parsed.data.inventoryItemId,
    p_movement_type: parsed.data.movementType,
    p_quantity_delta: parsed.data.quantityDelta,
    p_reason: parsed.data.reason || null,
  });

  if (error) {
    if (error.code === "22023") {
      return {
        ok: false,
        message: "Stock adjustment rejected: negative inventory is not allowed for this item.",
      };
    }
    if (error.code === "42501") {
      return { ok: false, message: "You do not have permission to adjust inventory." };
    }
    return { ok: false, message: "Could not record stock adjustment." };
  }

  const row = Array.isArray(data) ? data[0] : data;
  revalidatePath("/dashboard/inventory");
  revalidatePath("/dashboard/products");
  revalidatePath("/dashboard", "layout");
  return {
    ok: true,
    message: `Stock updated: ${row?.quantity_before ?? 0} → ${row?.quantity_after ?? 0}.`,
  };
}

export async function updateLowStockThresholdAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const tenantId = String(formData.get("tenantId") ?? "");
  const inventoryItemId = String(formData.get("inventoryItemId") ?? "");
  const threshold = Number.parseInt(String(formData.get("threshold") ?? "5"), 10);

  if (!Number.isInteger(threshold) || threshold < 0 || threshold > 100_000) {
    return { ok: false, message: "Threshold must be a non-negative whole number." };
  }

  const supabase = await createSupabaseServerClient();
  const userId = await requireCatalogRole(supabase, tenantId);
  if (!userId) return { ok: false, message: "Not authorized." };

  const { error } = await supabase
    .from("inventory_items")
    .update({ low_stock_threshold: threshold })
    .eq("id", inventoryItemId)
    .eq("tenant_id", tenantId);

  if (error) return { ok: false, message: "Could not update low-stock threshold." };
  revalidatePath("/dashboard/inventory");
  return { ok: true, message: "Low-stock threshold updated." };
}

/* -------------------------------------------------------------------------- */
/*                     Digital Assets (Private Storage Only)                  */
/* -------------------------------------------------------------------------- */

export async function uploadDigitalAssetAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const tenantId = String(formData.get("tenantId") ?? "");
  const productId = String(formData.get("productId") ?? "");
  const description = String(formData.get("description") ?? "").trim().slice(0, 400);
  const downloadLimit = parseOptionalInt(String(formData.get("downloadLimit") ?? ""));
  const expiryDays = parseOptionalInt(String(formData.get("expiryDays") ?? ""));
  const file = formData.get("file");

  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Choose a digital file to upload." };
  }
  if (file.size > MAX_DIGITAL_ASSET_BYTES) {
    return { ok: false, message: "Digital file must be 100 MB or smaller." };
  }

  const safeExt = (file.name.split(".").pop() ?? "").toLowerCase();
  if (!ALLOWED_DIGITAL_EXTENSIONS.has(safeExt)) {
    return {
      ok: false,
      message: "Unsupported file format. Allowed: PDF, ZIP, EPUB, audio, video, images, Office, CSV, TXT.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const userId = await requireCatalogRole(supabase, tenantId);
  if (!userId) return { ok: false, message: "Not authorized to upload digital assets." };

  const objectPath = `${tenantId}/digital/${productId}/${crypto.randomUUID()}.${safeExt}`;
  const { error: uploadErr } = await supabase.storage
    .from("store-private")
    .upload(objectPath, Buffer.from(await file.arrayBuffer()), {
      contentType: file.type || "application/octet-stream",
      cacheControl: "0",
      upsert: false,
    });

  if (uploadErr) {
    return { ok: false, message: "Private file upload failed. Confirm store-private bucket policies." };
  }

  const { error: dbErr } = await supabase.from("digital_assets").insert({
    tenant_id: tenantId,
    product_id: productId,
    storage_path: objectPath,
    file_name: file.name.slice(0, 200),
    description: description || null,
    mime_type: file.type || "application/octet-stream",
    file_size_bytes: file.size,
    download_limit: downloadLimit,
    expiry_days: expiryDays,
    created_by: userId,
  });

  if (dbErr) {
    await supabase.storage.from("store-private").remove([objectPath]);
    return { ok: false, message: "Could not save digital asset metadata." };
  }

  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: tenantId,
    p_action: "digital_asset.uploaded",
    p_resource_type: "digital_asset",
    p_resource_id: productId,
    p_after_json: { file_name: file.name.slice(0, 200), size_bytes: file.size },
  });

  revalidatePath(`/dashboard/products/${productId}`);
  return {
    ok: true,
    message: "Digital file stored privately. No public URL is exposed; purchase entitlements connect in Phase 6.",
  };
}

export async function deleteDigitalAssetAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const tenantId = String(formData.get("tenantId") ?? "");
  const productId = String(formData.get("productId") ?? "");
  const assetId = String(formData.get("assetId") ?? "");

  const supabase = await createSupabaseServerClient();
  const userId = await requireCatalogRole(supabase, tenantId);
  if (!userId) return { ok: false, message: "Not authorized." };

  const { data: asset } = await supabase
    .from("digital_assets")
    .select("storage_path")
    .eq("id", assetId)
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (!asset) return { ok: false, message: "Asset not found." };

  const { error } = await supabase
    .from("digital_assets")
    .delete()
    .eq("id", assetId)
    .eq("tenant_id", tenantId);
  if (error) return { ok: false, message: "Could not delete digital asset." };

  await supabase.storage.from("store-private").remove([asset.storage_path]);
  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: tenantId,
    p_action: "digital_asset.deleted",
    p_resource_type: "digital_asset",
    p_resource_id: assetId,
    p_after_json: {},
  });

  revalidatePath(`/dashboard/products/${productId}`);
  return { ok: true, message: "Digital file deleted." };
}
