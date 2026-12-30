"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Package, ShoppingCart } from "lucide-react";
import { getPublicLogoUrl } from "@/config/business";
import { buildStorefrontHref } from "@/components/storefront/storefront-shell";
import { formatStorePrice } from "@/components/storefront/storefront-product-grid";
import type { PublicStorefrontProductDetail } from "@/types/storefront";

interface ProductDetailClientProps {
  basePath: string;
  previewToken?: string | null;
  product: PublicStorefrontProductDetail;
  primaryColor: string;
}

export function ProductDetailClient({
  basePath,
  previewToken,
  product,
  primaryColor,
}: ProductDetailClientProps) {
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [cartFeedback, setCartFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const activeVariant =
    product.variants.length > 0 ? product.variants[selectedVariantIdx] ?? product.variants[0] : null;

  const tenantKey = basePath.replace(/^\/sites\//, "").split("/")[0] || "";

  async function handleAddToCart() {
    if (!tenantKey) return;
    setAdding(true);
    setCartFeedback(null);
    try {
      const res = await fetch(`/api/storefront/${encodeURIComponent(tenantKey)}/cart`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productSlug: product.slug,
          variantTitle: activeVariant?.title ?? null,
          quantity,
        }),
      });
      const json = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setCartFeedback({ ok: false, message: json?.error || "Could not add item to cart." });
      } else {
        setCartFeedback({ ok: true, message: `Added ${quantity} × ${product.name} to cart.` });
      }
    } catch {
      setCartFeedback({ ok: false, message: "Network error. Please try again." });
    } finally {
      setAdding(false);
    }
  }

  const displayPriceMinor = activeVariant?.price_minor ?? product.price_minor;
  const displaySaleMinor = activeVariant?.sale_price_minor ?? product.sale_price_minor;
  const hasSale =
    displaySaleMinor !== null && BigInt(displaySaleMinor) < BigInt(displayPriceMinor);

  const mainImagePath =
    activeVariant?.image_path ||
    product.images[selectedImageIdx]?.storage_path ||
    product.images[0]?.storage_path ||
    null;
  const mainImageUrl = mainImagePath ? getPublicLogoUrl(mainImagePath) : null;

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center gap-3 text-xs opacity-70">
        <Link
          href={buildStorefrontHref(basePath, "/shop", previewToken)}
          className="inline-flex items-center gap-1 hover:opacity-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to shop
        </Link>
        {product.category_slug && product.category_name ? (
          <>
            <span>/</span>
            <Link
              href={buildStorefrontHref(
                basePath,
                `/categories/${product.category_slug}`,
                previewToken,
              )}
              className="hover:underline"
            >
              {product.category_name}
            </Link>
          </>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Image Gallery */}
        <div className="space-y-3 lg:col-span-7">
          <div className="aspect-square overflow-hidden rounded-xl border border-black/10 bg-black/5">
            {mainImageUrl ? (
              <img
                src={mainImageUrl}
                alt={product.images[selectedImageIdx]?.alt_text ?? product.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center opacity-30">
                <Package className="h-12 w-12" />
              </div>
            )}
          </div>

          {product.images.length > 1 ? (
            <div className="grid grid-cols-5 gap-2.5">
              {product.images.map((img, idx) => {
                const thumbUrl = getPublicLogoUrl(img.storage_path);
                return (
                  <button
                    key={img.storage_path}
                    type="button"
                    onClick={() => setSelectedImageIdx(idx)}
                    className={`aspect-square overflow-hidden rounded-lg border transition-colors ${
                      selectedImageIdx === idx
                        ? "border-slate-900 ring-1 ring-slate-900"
                        : "border-black/10 opacity-75 hover:opacity-100"
                    }`}
                  >
                    {thumbUrl ? (
                      <img
                        src={thumbUrl}
                        alt={img.alt_text ?? product.name}
                        className="h-full w-full object-cover"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Product Info */}
        <div className="space-y-6 lg:col-span-5">
          <div>
            {product.brand ? (
              <p className="text-xs font-medium uppercase tracking-widest opacity-55">
                {product.brand}
              </p>
            ) : null}
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">{product.name}</h1>

            <div className="mt-4 flex items-baseline gap-3 tabular-nums">
              <span className="text-2xl font-semibold">
                {formatStorePrice(
                  hasSale && displaySaleMinor ? displaySaleMinor : displayPriceMinor,
                  product.currency,
                )}
              </span>
              {hasSale ? (
                <span className="text-base line-through opacity-45">
                  {formatStorePrice(displayPriceMinor, product.currency)}
                </span>
              ) : null}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
              {product.stock_status === "in_stock" ? (
                <span className="font-medium text-emerald-700">In stock</span>
              ) : product.stock_status === "low_stock" ? (
                <span className="font-medium text-amber-700">Low stock</span>
              ) : (
                <span className="font-medium text-rose-700">Out of stock</span>
              )}
              {product.product_type === "digital" ? (
                <span className="rounded border border-black/15 px-2 py-0.5 text-[11px]">
                  Digital download
                </span>
              ) : null}
              {(activeVariant?.sku || product.sku) ? (
                <span className="font-mono text-[11px] opacity-60">
                  SKU: {activeVariant?.sku || product.sku}
                </span>
              ) : null}
            </div>
          </div>

          {product.short_description ? (
            <p className="text-sm leading-relaxed opacity-80">{product.short_description}</p>
          ) : null}

          {product.variants.length > 0 ? (
            <div className="space-y-2.5 border-t border-black/10 pt-5">
              <p className="text-xs font-semibold uppercase tracking-wider opacity-70">
                Select option
              </p>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((variant, idx) => {
                  const active = idx === selectedVariantIdx;
                  return (
                    <button
                      key={variant.title}
                      type="button"
                      onClick={() => setSelectedVariantIdx(idx)}
                      className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
                        active ? "border-transparent text-white" : "border-black/15 hover:border-black/40"
                      }`}
                      style={active ? { backgroundColor: primaryColor } : undefined}
                    >
                      {variant.title}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="space-y-3 border-t border-black/10 pt-5">
            {product.stock_status === "out_of_stock" ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
                This item is currently out of stock. Check back soon or visit our{" "}
                <Link
                  href={buildStorefrontHref(basePath, "/contact", previewToken)}
                  className="underline underline-offset-4"
                >
                  Contact page
                </Link>
                .
              </div>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <div className="inline-flex items-center rounded-xl border border-black/15 bg-white">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="px-3 py-2.5 text-sm font-medium opacity-75 hover:opacity-100"
                      aria-label="Decrease quantity"
                    >
                      −
                    </button>
                    <span className="min-w-[2.25rem] text-center text-sm font-semibold tabular-nums">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                      className="px-3 py-2.5 text-sm font-medium opacity-75 hover:opacity-100"
                      aria-label="Increase quantity"
                    >
                      +
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={adding}
                    onClick={handleAddToCart}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <ShoppingCart className="h-4 w-4" />
                    {adding ? "Adding..." : "Add to cart"}
                  </button>
                </div>

                {cartFeedback ? (
                  <div
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                      cartFeedback.ok
                        ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                        : "border-rose-200 bg-rose-50 text-rose-800"
                    }`}
                  >
                    <span>{cartFeedback.message}</span>
                    {cartFeedback.ok ? (
                      <Link
                        href={buildStorefrontHref(basePath, "/cart", previewToken)}
                        className="shrink-0 font-semibold underline underline-offset-4"
                      >
                        View cart
                      </Link>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}
          </div>

          {product.description ? (
            <div className="border-t border-black/10 pt-6">
              <h2 className="text-sm font-semibold">Description</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed opacity-80">
                {product.description}
              </p>
            </div>
          ) : null}

          {product.weight_grams ? (
            <p className="border-t border-black/10 pt-4 text-xs opacity-65">
              Package weight: <span className="font-mono tabular-nums">{product.weight_grams} g</span>
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
