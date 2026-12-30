"use client";

import Link from "next/link";
import { Bookmark, Package } from "lucide-react";
import { getPublicLogoUrl } from "@/config/business";
import { createMoney, formatMoney, isSupportedCurrency } from "@/lib/money";
import { buildStorefrontHref } from "@/components/storefront/storefront-shell";
import type { PublicStorefrontProduct } from "@/types/storefront";

export function formatStorePrice(minor: string, currency: string): string {
  const amt = BigInt(minor || "0");
  if (isSupportedCurrency(currency)) {
    return formatMoney(createMoney(amt, currency));
  }
  return `${currency} ${(Number(amt) / 100).toFixed(2)}`;
}

interface StorefrontProductGridProps {
  basePath: string;
  previewToken?: string | null;
  products: PublicStorefrontProduct[];
  primaryColor: string;
  variant?: "minimal" | "portrait" | "tech" | "soft" | "compact" | "retail";
  isBuilderPreview?: boolean;
}

export function StorefrontProductGrid({
  basePath,
  previewToken,
  products,
  primaryColor,
  variant = "minimal",
  isBuilderPreview,
}: StorefrontProductGridProps) {
  if (products.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-black/15 bg-white/70 px-6 py-14 text-center">
        <Package className="mx-auto h-7 w-7 opacity-40" />
        <p className="mt-3 text-sm font-medium">No published products yet</p>
        <p className="mt-1 text-xs opacity-65">
          Products added and published from the merchant dashboard will appear here automatically.
        </p>
      </div>
    );
  }

  const gridClass =
    variant === "compact"
      ? "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
      : variant === "portrait"
        ? "grid grid-cols-2 gap-6 lg:grid-cols-3"
        : variant === "soft"
          ? "grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
          : "grid grid-cols-2 gap-4 lg:grid-cols-4";

  const imageAspect =
    variant === "portrait"
      ? "aspect-[3/4]"
      : variant === "soft"
        ? "aspect-[4/5]"
        : "aspect-square";

  const cardShape =
    variant === "soft"
      ? "overflow-hidden rounded-3xl border border-black/5 bg-white"
      : variant === "tech"
        ? "overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
        : variant === "compact"
          ? "overflow-hidden rounded-xl border border-black/10 bg-white"
          : variant === "portrait"
            ? "overflow-hidden bg-transparent"
            : "overflow-hidden rounded-2xl border border-slate-200/90 bg-white";

  return (
    <div className={gridClass}>
      {products.map((product) => {
        const imageUrl = product.primary_image_path
          ? getPublicLogoUrl(product.primary_image_path)
          : null;
        const hasSale =
          product.sale_price_minor !== null &&
          BigInt(product.sale_price_minor) < BigInt(product.price_minor);

        return (
          <Link
            key={product.slug}
            href={buildStorefrontHref(basePath, `/products/${product.slug}`, previewToken)}
            onClick={(e) => {
              if (isBuilderPreview) e.preventDefault();
            }}
            className={`group flex flex-col transition-transform duration-200 hover:-translate-y-0.5 ${cardShape}`}
          >
            <div className={`relative w-full overflow-hidden bg-[#EEF2EF] ${imageAspect}`}>
              {imageUrl ? (
                <img
                  src={imageUrl}
                  alt={product.name}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center opacity-35">
                  <Package className="h-8 w-8" />
                </div>
              )}

              {product.stock_status === "out_of_stock" ? (
                <span className="absolute left-2.5 top-2.5 rounded-full bg-slate-900/85 px-2.5 py-0.5 text-[10px] font-medium text-white">
                  Out of stock
                </span>
              ) : product.stock_status === "low_stock" ? (
                <span className="absolute left-2.5 top-2.5 rounded-full bg-[#F6ECE4] px-2.5 py-0.5 text-[10px] font-medium text-[#B45309]">
                  Low stock
                </span>
              ) : (
                <span className="absolute left-2.5 top-2.5 rounded-full bg-[#E3EFE8] px-2.5 py-0.5 text-[10px] font-medium text-[#13382C]">
                  In stock
                </span>
              )}

              {hasSale ? (
                <span
                  className="absolute right-2.5 top-2.5 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white"
                  style={{ backgroundColor: primaryColor }}
                >
                  Sale
                </span>
              ) : null}
            </div>

            <div className={`flex flex-1 flex-col ${variant === "portrait" ? "pt-3" : variant === "compact" ? "p-3" : "p-3.5"}`}>
              <h3
                className={`font-semibold leading-snug text-slate-900 ${
                  variant === "compact" ? "text-xs" : "text-sm"
                }`}
              >
                {product.name}
              </h3>
              {product.category_name ? (
                <p className="mt-0.5 text-[11px] text-slate-500">{product.category_name}</p>
              ) : variant === "tech" && product.brand ? (
                <p className="mt-0.5 font-mono text-[11px] text-slate-500">{product.brand}</p>
              ) : null}

              <div className="mt-2 flex items-baseline gap-2 tabular-nums">
                <span className={variant === "compact" ? "text-xs font-semibold" : "text-sm font-semibold text-slate-900"}>
                  {formatStorePrice(
                    hasSale && product.sale_price_minor ? product.sale_price_minor : product.price_minor,
                    product.currency,
                  )}
                </span>
                {hasSale ? (
                  <span className="text-xs line-through opacity-45">
                    {formatStorePrice(product.price_minor, product.currency)}
                  </span>
                ) : null}
              </div>

              <div className="mt-auto flex items-center gap-1.5 pt-3">
                <span
                  className="flex-1 rounded-lg py-1.5 text-center text-xs font-medium text-white"
                  style={{ backgroundColor: primaryColor }}
                >
                  View details
                </span>
                <span
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500"
                  aria-hidden="true"
                >
                  <Bookmark className="h-3.5 w-3.5" />
                </span>
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
