"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  FileLock2,
  ImagePlus,
  Layers,
  Lock,
  Plus,
  Save,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getPublicLogoUrl } from "@/config/business";
import { minorToEditableMajor, slugifyCatalogLabel } from "@/lib/catalog/pricing";
import { SUPPORTED_CURRENCIES } from "@/lib/money";
import {
  deleteDigitalAssetAction,
  deleteProductAction,
  deleteProductImageAction,
  deleteVariantAction,
  generateVariantsAction,
  moveProductImageOrderAction,
  saveProductAction,
  saveVariantAction,
  setPrimaryProductImageAction,
  uploadDigitalAssetAction,
  uploadProductImageAction,
} from "@/modules/catalog/actions";
import type { ActionResult } from "@/types/auth";
import type {
  CategoryRecord,
  DigitalAssetRecord,
  InventoryItemDetail,
  ProductImageRecord,
  ProductRecord,
  ProductType,
  ProductVariantRecord,
} from "@/types/catalog";

interface ProductEditorClientProps {
  tenantId: string;
  defaultCurrency: string;
  canWrite: boolean;
  canDelete: boolean;
  product: ProductRecord | null;
  categories: CategoryRecord[];
  images: ProductImageRecord[];
  variants: ProductVariantRecord[];
  inventory: InventoryItemDetail[];
  digitalAssets: DigitalAssetRecord[];
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ProductEditorClient({
  tenantId,
  defaultCurrency,
  canWrite,
  canDelete,
  product,
  categories,
  images,
  variants,
  inventory,
  digitalAssets,
}: ProductEditorClientProps) {
  const router = useRouter();
  const isNew = !product;
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const [name, setName] = useState(product?.name ?? "");
  const [slug, setSlug] = useState(product?.slug ?? "");
  const [slugEdited, setSlugEdited] = useState(Boolean(product?.slug));
  const [productType, setProductType] = useState<ProductType>(product?.product_type ?? "physical");

  const defaultInv = inventory.find((i) => !i.variant_id) ?? inventory[0];

  function handleSaveProduct(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);
    setFieldErrors({});
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await saveProductAction(null, formData);
      if (res) {
        setFeedback({ ok: res.ok, message: res.message, fieldErrors: res.fieldErrors });
        setFieldErrors(res.fieldErrors ?? {});
        if (res.ok) router.refresh();
      }
    });
  }

  function runSubAction(fn: () => Promise<ActionResult>, resetForm?: HTMLFormElement) {
    setFeedback(null);
    startTransition(async () => {
      const res = await fn();
      setFeedback(res);
      if (res.ok) {
        resetForm?.reset();
        router.refresh();
      }
    });
  }

  function handleDeleteProduct() {
    if (!product) return;
    if (!window.confirm("Permanently delete this product and its media? This cannot be undone.")) {
      return;
    }
    const fd = new FormData();
    fd.set("tenantId", tenantId);
    fd.set("productId", product.id);
    startTransition(async () => {
      const res = await deleteProductAction(fd);
      if (res.ok) {
        router.push("/dashboard/products");
        router.refresh();
      } else {
        setFeedback(res);
      }
    });
  }

  const inputClass =
    "mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:bg-slate-50 disabled:text-slate-500";
  const labelClass = "block text-xs font-medium text-slate-700";

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard/products"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            aria-label="Back to products"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
              {isNew ? "Add Product" : product.name}
            </h1>
            <p className="mt-0.5 text-sm text-slate-600">
              {isNew
                ? "Create a physical or digital product. Media, variants, and private files unlock after the first save."
                : `Last updated ${new Date(product.updated_at).toLocaleDateString()}`}
            </p>
          </div>
        </div>

        {!isNew && canDelete ? (
          <Button
            type="button"
            variant="danger"
            disabled={isPending}
            onClick={handleDeleteProduct}
          >
            <Trash2 className="mr-1.5 h-4 w-4" />
            Delete product
          </Button>
        ) : null}
      </div>

      {feedback?.message ? (
        <Alert tone={feedback.ok ? "success" : "error"}>{feedback.message}</Alert>
      ) : null}

      <form onSubmit={handleSaveProduct} className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <input type="hidden" name="tenantId" value={tenantId} />
        <input type="hidden" name="productId" value={product?.id ?? ""} />

        {/* Main Left Column */}
        <div className="space-y-6 lg:col-span-2">
          {/* 1. General Information */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">1. General Information</h2>
            <p className="mt-1 text-xs text-slate-500">
              Core catalog identity shown on your storefront and product detail page.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="prod-name">
                  Product name *
                </label>
                <input
                  id="prod-name"
                  name="name"
                  type="text"
                  required
                  disabled={!canWrite}
                  value={name}
                  onChange={(e) => {
                    const next = e.target.value;
                    setName(next);
                    if (!slugEdited) setSlug(slugifyCatalogLabel(next, 130));
                  }}
                  placeholder="e.g. Organic Shea Body Butter"
                  className={inputClass}
                />
                {fieldErrors.name?.[0] ? (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.name[0]}</p>
                ) : null}
              </div>

              <div>
                <label className={labelClass} htmlFor="prod-slug">
                  URL slug
                </label>
                <input
                  id="prod-slug"
                  name="slug"
                  type="text"
                  disabled={!canWrite}
                  value={slug}
                  onChange={(e) => {
                    setSlugEdited(true);
                    setSlug(e.target.value);
                  }}
                  placeholder="organic-shea-body-butter"
                  className={`${inputClass} font-mono text-xs`}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="prod-type">
                  Product type
                </label>
                <select
                  id="prod-type"
                  name="productType"
                  disabled={!canWrite}
                  value={productType}
                  onChange={(e) => setProductType(e.target.value as ProductType)}
                  className={inputClass}
                >
                  <option value="physical">Physical (shipped & tracked stock)</option>
                  <option value="digital">Digital (private downloadable file)</option>
                </select>
              </div>

              <div>
                <label className={labelClass} htmlFor="prod-brand">
                  Brand / maker
                </label>
                <input
                  id="prod-brand"
                  name="brand"
                  type="text"
                  disabled={!canWrite}
                  defaultValue={product?.brand ?? ""}
                  placeholder="Optional"
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass} htmlFor="prod-sku">
                    SKU
                  </label>
                  <input
                    id="prod-sku"
                    name="sku"
                    type="text"
                    disabled={!canWrite}
                    defaultValue={product?.sku ?? ""}
                    placeholder="SB-250"
                    className={`${inputClass} font-mono text-xs`}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="prod-barcode">
                    Barcode
                  </label>
                  <input
                    id="prod-barcode"
                    name="barcode"
                    type="text"
                    disabled={!canWrite}
                    defaultValue={product?.barcode ?? ""}
                    placeholder="EAN/UPC"
                    className={`${inputClass} font-mono text-xs`}
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="prod-short">
                  Short summary
                </label>
                <input
                  id="prod-short"
                  name="shortDescription"
                  type="text"
                  maxLength={280}
                  disabled={!canWrite}
                  defaultValue={product?.short_description ?? ""}
                  placeholder="One-sentence highlight displayed on product cards"
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="prod-desc">
                  Full description
                </label>
                <textarea
                  id="prod-desc"
                  name="description"
                  rows={5}
                  disabled={!canWrite}
                  defaultValue={product?.description ?? ""}
                  placeholder="Ingredients, dimensions, care instructions, or what is included..."
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          {/* 3. Pricing */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">3. Pricing</h2>
            <p className="mt-1 text-xs text-slate-500">
              Stored securely in integer minor currency units (no floating-point rounding).
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div>
                <label className={labelClass} htmlFor="prod-currency">
                  Currency
                </label>
                <select
                  id="prod-currency"
                  name="currency"
                  disabled={!canWrite}
                  defaultValue={product?.currency ?? defaultCurrency}
                  className={inputClass}
                >
                  {SUPPORTED_CURRENCIES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor="prod-price">
                  Selling price *
                </label>
                <input
                  id="prod-price"
                  name="sellingPrice"
                  type="text"
                  inputMode="decimal"
                  required
                  disabled={!canWrite}
                  defaultValue={product ? minorToEditableMajor(product.price_minor) : ""}
                  placeholder="0.00"
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="prod-sale">
                  Sale price
                </label>
                <input
                  id="prod-sale"
                  name="salePrice"
                  type="text"
                  inputMode="decimal"
                  disabled={!canWrite}
                  defaultValue={
                    product?.sale_price_minor ? minorToEditableMajor(product.sale_price_minor) : ""
                  }
                  placeholder="Optional"
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="prod-cost">
                  Cost price
                </label>
                <input
                  id="prod-cost"
                  name="costPrice"
                  type="text"
                  inputMode="decimal"
                  disabled={!canWrite}
                  defaultValue={product ? minorToEditableMajor(product.cost_price_minor) : "0.00"}
                  placeholder="0.00"
                  className={`${inputClass} tabular-nums`}
                />
                <p className="mt-1 text-[11px] text-slate-500">Private; never shown publicly.</p>
              </div>
            </div>
          </section>

          {/* 5. Inventory & Shipping / Digital Rules */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">
              {productType === "digital" ? "5. Digital Delivery Rules" : "5. Inventory & Shipping"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {productType === "digital"
                ? "Configure download limits and link expiry. Purchase entitlements connect in Phase 6."
                : "Set stock defaults and package dimensions. Adjust live stock counts from the Inventory page."}
            </p>

            {productType === "digital" ? (
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor="prod-dl-limit">
                    Download limit per purchase
                  </label>
                  <input
                    id="prod-dl-limit"
                    name="digitalDownloadLimit"
                    type="number"
                    min={1}
                    max={1000}
                    disabled={!canWrite}
                    defaultValue={product?.digital_download_limit ?? ""}
                    placeholder="Unlimited if blank"
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="prod-dl-expiry">
                    Access expiry (days)
                  </label>
                  <input
                    id="prod-dl-expiry"
                    name="digitalExpiryDays"
                    type="number"
                    min={1}
                    max={3650}
                    disabled={!canWrite}
                    defaultValue={product?.digital_expiry_days ?? ""}
                    placeholder="Never expires if blank"
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {isNew ? (
                    <div>
                      <label className={labelClass} htmlFor="prod-init-stock">
                        Initial stock quantity
                      </label>
                      <input
                        id="prod-init-stock"
                        name="initialStock"
                        type="number"
                        min={0}
                        max={1000000}
                        disabled={!canWrite}
                        defaultValue={0}
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                  ) : (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                      <span className="text-xs font-medium text-slate-600">Current on-hand stock</span>
                      <div className="mt-1 flex items-baseline justify-between">
                        <span className="text-lg font-semibold tabular-nums text-slate-900">
                          {inventory.reduce((s, i) => s + i.quantity_available, 0)}
                        </span>
                        <Link
                          href="/dashboard/inventory"
                          className="text-xs font-medium text-slate-900 underline underline-offset-4"
                        >
                          Adjust in Inventory
                        </Link>
                      </div>
                    </div>
                  )}

                  {isNew ? (
                    <div>
                      <label className={labelClass} htmlFor="prod-low-threshold">
                        Low-stock alert threshold
                      </label>
                      <input
                        id="prod-low-threshold"
                        name="lowStockThreshold"
                        type="number"
                        min={0}
                        max={100000}
                        disabled={!canWrite}
                        defaultValue={defaultInv?.low_stock_threshold ?? 5}
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                  ) : null}
                </div>

                <label className="flex items-start gap-2.5 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    name="allowNegativeStock"
                    disabled={!canWrite}
                    defaultChecked={product?.allow_negative_stock ?? false}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                  <span>
                    Allow negative stock adjustments (owners &amp; admins only)
                  </span>
                </label>

                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div>
                    <label className={labelClass} htmlFor="prod-weight">
                      Weight (g)
                    </label>
                    <input
                      id="prod-weight"
                      name="weightGrams"
                      type="number"
                      min={0}
                      disabled={!canWrite}
                      defaultValue={product?.weight_grams ?? ""}
                      placeholder="0"
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="prod-len">
                      Length (mm)
                    </label>
                    <input
                      id="prod-len"
                      name="lengthMm"
                      type="number"
                      min={0}
                      disabled={!canWrite}
                      defaultValue={product?.length_mm ?? ""}
                      placeholder="0"
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="prod-wid">
                      Width (mm)
                    </label>
                    <input
                      id="prod-wid"
                      name="widthMm"
                      type="number"
                      min={0}
                      disabled={!canWrite}
                      defaultValue={product?.width_mm ?? ""}
                      placeholder="0"
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="prod-hei">
                      Height (mm)
                    </label>
                    <input
                      id="prod-hei"
                      name="heightMm"
                      type="number"
                      min={0}
                      disabled={!canWrite}
                      defaultValue={product?.height_mm ?? ""}
                      placeholder="0"
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* 7. SEO */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">7. Search Engine Metadata</h2>
            <p className="mt-1 text-xs text-slate-500">
              Used for meta tags, social share cards, and structured product data on your live storefront.
            </p>
            <div className="mt-4 space-y-4">
              <div>
                <label className={labelClass} htmlFor="prod-seo-title">
                  SEO title
                </label>
                <input
                  id="prod-seo-title"
                  name="seoTitle"
                  type="text"
                  maxLength={70}
                  disabled={!canWrite}
                  defaultValue={product?.seo_title ?? ""}
                  placeholder="Defaults to product name"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="prod-seo-desc">
                  SEO description
                </label>
                <textarea
                  id="prod-seo-desc"
                  name="seoDescription"
                  rows={2}
                  maxLength={170}
                  disabled={!canWrite}
                  defaultValue={product?.seo_description ?? ""}
                  placeholder="Concise summary for Google and social previews"
                  className={inputClass}
                />
              </div>
            </div>
          </section>
        </div>

        {/* Right Sidebar */}
        <div className="space-y-6">
          {/* 8. Publishing */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">8. Publishing</h2>
            <div className="mt-4 space-y-4">
              <div>
                <label className={labelClass} htmlFor="prod-status">
                  Status
                </label>
                <select
                  id="prod-status"
                  name="status"
                  disabled={!canWrite}
                  defaultValue={product?.status ?? "draft"}
                  className={inputClass}
                >
                  <option value="draft">Draft (hidden from shoppers)</option>
                  <option value="published">Published (live on storefront)</option>
                  <option value="archived">Archived</option>
                </select>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  name="isVisible"
                  disabled={!canWrite}
                  defaultChecked={product?.is_visible ?? true}
                  className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                />
                Visible in storefront catalogue
              </label>

              <label className="flex items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  name="isFeatured"
                  disabled={!canWrite}
                  defaultChecked={product?.is_featured ?? false}
                  className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                />
                Feature on homepage
              </label>

              {canWrite ? (
                <Button type="submit" disabled={isPending} className="w-full">
                  <Save className="mr-1.5 h-4 w-4" />
                  {isPending ? "Saving..." : isNew ? "Create product" : "Save changes"}
                </Button>
              ) : null}
            </div>
          </section>

          {/* 6. Categories */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">6. Category</h2>
            <p className="mt-1 text-xs text-slate-500">
              Assign this product to a category for storefront navigation.
            </p>
            <select
              id="prod-category"
              name="categoryId"
              disabled={!canWrite}
              defaultValue={product?.category_id ?? ""}
              className={`${inputClass} mt-4`}
            >
              <option value="">Uncategorized</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.parent_id ? "— " : ""}
                  {cat.name}
                </option>
              ))}
            </select>
            <Link
              href="/dashboard/categories"
              className="mt-3 inline-block text-xs font-medium text-slate-700 underline underline-offset-4 hover:text-slate-900"
            >
              Manage categories
            </Link>
          </section>
        </div>
      </form>

      {/* Sections available once product exists */}
      {!isNew ? (
        <div className="space-y-6">
          {/* 2. Images & Media */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">2. Images &amp; Media</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Upload up to 10 images (JPEG, PNG, WebP, AVIF, max 5 MB each). {images.length}/10 used.
                </p>
              </div>
              {canWrite && images.length < 10 ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    runSubAction(() => uploadProductImageAction(fd), e.currentTarget);
                  }}
                  className="flex flex-wrap items-center gap-2"
                >
                  <input type="hidden" name="tenantId" value={tenantId} />
                  <input type="hidden" name="productId" value={product.id} />
                  <input
                    type="file"
                    name="images"
                    multiple
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    required
                    className="block max-w-[220px] text-xs text-slate-600 file:mr-2 file:rounded-md file:border file:border-slate-200 file:bg-slate-50 file:px-2.5 file:py-1.5 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-100"
                  />
                  <Button type="submit" size="sm" variant="secondary" disabled={isPending}>
                    <ImagePlus className="mr-1.5 h-3.5 w-3.5" />
                    Upload
                  </Button>
                </form>
              ) : null}
            </div>

            {images.length === 0 ? (
              <div className="mt-5 rounded-lg border border-dashed border-slate-300 bg-slate-50/60 px-6 py-10 text-center">
                <p className="text-sm font-medium text-slate-700">No product images yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Add clear photos from multiple angles for your storefront gallery.
                </p>
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
                {images.map((img, idx) => {
                  const url = getPublicLogoUrl(img.storage_path);
                  return (
                    <div
                      key={img.id}
                      className={`overflow-hidden rounded-lg border bg-white ${
                        img.is_primary ? "border-slate-900 ring-1 ring-slate-900" : "border-slate-200"
                      }`}
                    >
                      <div className="relative aspect-square bg-slate-100">
                        {url ? (
                          <img
                            src={url}
                            alt={img.alt_text ?? product.name}
                            className="h-full w-full object-cover"
                          />
                        ) : null}
                        {img.is_primary ? (
                          <span className="absolute left-2 top-2 rounded bg-slate-900/90 px-1.5 py-0.5 text-[10px] font-medium text-white">
                            Primary
                          </span>
                        ) : null}
                      </div>
                      {canWrite ? (
                        <div className="flex items-center justify-between gap-1 border-t border-slate-100 p-1.5">
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              disabled={isPending || idx === 0}
                              onClick={() => {
                                const fd = new FormData();
                                fd.set("tenantId", tenantId);
                                fd.set("productId", product.id);
                                fd.set("imageId", img.id);
                                fd.set("direction", "up");
                                runSubAction(() => moveProductImageOrderAction(fd));
                              }}
                              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                              title="Move left"
                            >
                              <ArrowUp className="h-3.5 w-3.5 -rotate-90" />
                            </button>
                            <button
                              type="button"
                              disabled={isPending || idx === images.length - 1}
                              onClick={() => {
                                const fd = new FormData();
                                fd.set("tenantId", tenantId);
                                fd.set("productId", product.id);
                                fd.set("imageId", img.id);
                                fd.set("direction", "down");
                                runSubAction(() => moveProductImageOrderAction(fd));
                              }}
                              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                              title="Move right"
                            >
                              <ArrowDown className="h-3.5 w-3.5 -rotate-90" />
                            </button>
                          </div>

                          <div className="flex items-center gap-0.5">
                            {!img.is_primary ? (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => {
                                  const fd = new FormData();
                                  fd.set("tenantId", tenantId);
                                  fd.set("productId", product.id);
                                  fd.set("imageId", img.id);
                                  runSubAction(() => setPrimaryProductImageAction(fd));
                                }}
                                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                title="Set as main image"
                              >
                                <Star className="h-3.5 w-3.5" />
                              </button>
                            ) : null}
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => {
                                const fd = new FormData();
                                fd.set("tenantId", tenantId);
                                fd.set("productId", product.id);
                                fd.set("imageId", img.id);
                                runSubAction(() => deleteProductImageAction(fd));
                              }}
                              className="rounded p-1 text-rose-600 hover:bg-rose-50"
                              title="Delete image"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Private Digital Assets */}
          {product.product_type === "digital" ? (
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                    <FileLock2 className="h-4 w-4 text-slate-700" />
                    Private Digital Files
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Stored in the private <code className="font-mono">store-private</code> bucket.
                    Files never expose permanent public URLs; secure purchase download links connect in Phase 6.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700">
                  <Lock className="h-3 w-3" /> Private storage
                </span>
              </div>

              {canWrite ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    runSubAction(() => uploadDigitalAssetAction(fd), e.currentTarget);
                  }}
                  className="mt-5 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-4"
                >
                  <input type="hidden" name="tenantId" value={tenantId} />
                  <input type="hidden" name="productId" value={product.id} />
                  <div className="sm:col-span-2">
                    <label className={labelClass}>File (max 100 MB)</label>
                    <input
                      type="file"
                      name="file"
                      required
                      className="mt-1.5 block w-full text-xs text-slate-600 file:mr-2 file:rounded-md file:border file:border-slate-200 file:bg-white file:px-2.5 file:py-1.5 file:text-xs file:font-medium file:text-slate-700"
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Download limit</label>
                    <input
                      type="number"
                      name="downloadLimit"
                      min={1}
                      placeholder="Default"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Expiry (days)</label>
                    <input
                      type="number"
                      name="expiryDays"
                      min={1}
                      placeholder="Default"
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="text"
                      name="description"
                      maxLength={400}
                      placeholder="Optional internal note or buyer file description"
                      className={inputClass}
                    />
                  </div>
                  <div className="flex items-end">
                    <Button type="submit" variant="secondary" disabled={isPending} className="w-full">
                      <Upload className="mr-1.5 h-3.5 w-3.5" />
                      Upload private file
                    </Button>
                  </div>
                </form>
              ) : null}

              {digitalAssets.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">No digital files uploaded yet.</p>
              ) : (
                <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-left text-xs font-medium text-slate-600">
                      <tr>
                        <th className="px-4 py-2.5">File</th>
                        <th className="px-4 py-2.5">Size</th>
                        <th className="px-4 py-2.5">Limits</th>
                        <th className="px-4 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {digitalAssets.map((asset) => (
                        <tr key={asset.id}>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900">{asset.file_name}</p>
                            {asset.description ? (
                              <p className="text-xs text-slate-500">{asset.description}</p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-600">
                            {formatBytes(asset.file_size_bytes)}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {asset.download_limit ? `${asset.download_limit} downloads` : "Unlimited"}
                            {" · "}
                            {asset.expiry_days ? `${asset.expiry_days}d expiry` : "No expiry"}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {canWrite ? (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => {
                                  const fd = new FormData();
                                  fd.set("tenantId", tenantId);
                                  fd.set("productId", product.id);
                                  fd.set("assetId", asset.id);
                                  runSubAction(() => deleteDigitalAssetAction(fd));
                                }}
                                className="text-xs font-medium text-rose-600 hover:text-rose-700"
                              >
                                Remove
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : null}

          {/* 4. Variants & Bulk Combination Generator */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <Layers className="h-4 w-4 text-slate-700" />
                  4. Variants
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Add individual variants or generate combinations (e.g. Size &times; Color). Each variant tracks its own SKU and inventory row.
                </p>
              </div>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {variants.length} variant(s)
              </span>
            </div>

            {variants.length > 0 ? (
              <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-medium text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">Variant</th>
                      <th className="px-4 py-2.5">SKU</th>
                      <th className="px-4 py-2.5">Price override</th>
                      <th className="px-4 py-2.5">Active</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {variants.map((v) => (
                      <tr key={v.id}>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{v.title}</td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                          {v.sku ?? "—"}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-slate-700">
                          {v.price_minor
                            ? `${product.currency} ${minorToEditableMajor(v.price_minor)}`
                            : "Inherits base"}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600">
                          {v.is_active ? "Yes" : "No"}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {canWrite ? (
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => {
                                const fd = new FormData();
                                fd.set("tenantId", tenantId);
                                fd.set("productId", product.id);
                                fd.set("variantId", v.id);
                                runSubAction(() => deleteVariantAction(fd));
                              }}
                              className="text-xs font-medium text-rose-600 hover:text-rose-700"
                            >
                              Delete
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-4 text-xs text-slate-500">
                No variants added. Single-SKU product pricing and inventory apply.
              </p>
            )}

            {canWrite ? (
              <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Single Variant Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    runSubAction(() => saveVariantAction(fd), e.currentTarget);
                  }}
                  className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/50 p-4"
                >
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Add single variant
                  </h3>
                  <input type="hidden" name="tenantId" value={tenantId} />
                  <input type="hidden" name="productId" value={product.id} />
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Variant title *</label>
                      <input
                        name="title"
                        required
                        placeholder="e.g. Large / Black"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>SKU</label>
                      <input name="sku" placeholder="Optional" className={`${inputClass} font-mono text-xs`} />
                    </div>
                    <div>
                      <label className={labelClass}>Price override</label>
                      <input
                        name="sellingPrice"
                        inputMode="decimal"
                        placeholder="Base price if blank"
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Initial stock</label>
                      <input
                        name="initialStock"
                        type="number"
                        min={0}
                        defaultValue={0}
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                  </div>
                  <Button type="submit" size="sm" variant="secondary" disabled={isPending}>
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    Add variant
                  </Button>
                </form>

                {/* Bulk Combination Generator */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    runSubAction(() => generateVariantsAction(fd), e.currentTarget);
                  }}
                  className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/50 p-4"
                >
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Generate combinations (up to 50)
                  </h3>
                  <input type="hidden" name="tenantId" value={tenantId} />
                  <input type="hidden" name="productId" value={product.id} />
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className={labelClass}>Option 1</label>
                      <input name="option1Name" placeholder="Size" className={inputClass} />
                    </div>
                    <div className="col-span-2">
                      <label className={labelClass}>Values (comma-separated)</label>
                      <input name="option1Values" placeholder="S, M, L, XL" className={inputClass} />
                    </div>
                    <div>
                      <label className={labelClass}>Option 2</label>
                      <input name="option2Name" placeholder="Color" className={inputClass} />
                    </div>
                    <div className="col-span-2">
                      <label className={labelClass}>Values (comma-separated)</label>
                      <input name="option2Values" placeholder="Black, Sand" className={inputClass} />
                    </div>
                  </div>
                  <Button type="submit" size="sm" variant="secondary" disabled={isPending}>
                    <Layers className="mr-1.5 h-3.5 w-3.5" />
                    Generate variants
                  </Button>
                </form>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
    </div>
  );
}
