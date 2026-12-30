import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Search } from "lucide-react";
import { PausedStorefrontNotice } from "@/components/storefront/paused-storefront";
import { StorefrontProductGrid } from "@/components/storefront/storefront-product-grid";
import { buildStorefrontHref, StorefrontShell } from "@/components/storefront/storefront-shell";
import {
  buildStorefrontMetadata,
  loadStorefrontForRequest,
  safeDecodeTenantKey,
} from "@/app/sites/[tenantKey]/_lib";
import {
  getPublicStorefrontCategories,
  getPublicStorefrontProducts,
} from "@/modules/storefront/service";

interface ShopPageProps {
  params: Promise<{ tenantKey: string }>;
  searchParams: Promise<{ q?: string; category?: string; preview?: string }>;
}

export async function generateMetadata({ params, searchParams }: ShopPageProps): Promise<Metadata> {
  const { tenantKey } = await params;
  const sp = await searchParams;
  const decodedKey = safeDecodeTenantKey(tenantKey);
  if (!decodedKey) return { title: "Store not found", robots: { index: false, follow: false } };
  const { bundle } = await loadStorefrontForRequest(decodedKey, sp.preview);
  return buildStorefrontMetadata({
    bundle,
    pageTitle: "Shop",
    pageDescription: bundle ? `Browse published products from ${bundle.store_name}.` : undefined,
    canonicalPath: "/shop",
  });
}

export default async function StorefrontShopPage({ params, searchParams }: ShopPageProps) {
  const { tenantKey } = await params;
  const sp = await searchParams;
  const decodedKey = safeDecodeTenantKey(tenantKey);
  if (!decodedKey) notFound();

  const { bundle, doc, effectivePreviewToken } = await loadStorefrontForRequest(
    decodedKey,
    sp.preview,
  );
  if (!bundle || !doc) notFound();
  if (bundle.availability !== "live" && !bundle.is_preview) return <PausedStorefrontNotice />;

  const basePath = `/sites/${encodeURIComponent(decodedKey)}`;
  const [categories, products] = await Promise.all([
    getPublicStorefrontCategories(decodedKey, effectivePreviewToken),
    getPublicStorefrontProducts(decodedKey, {
      categorySlug: sp.category || null,
      search: sp.q || null,
      previewToken: effectivePreviewToken,
      limit: 60,
    }),
  ]);

  return (
    <StorefrontShell
      basePath={basePath}
      previewToken={effectivePreviewToken}
      storeName={bundle.store_name}
      businessName={bundle.business_name}
      logoPath={bundle.logo_path}
      supportEmail={bundle.support_email}
      contactPhone={bundle.contact_phone}
      address={bundle.address_json}
      themeKey={bundle.theme_key}
      doc={doc}
      isPreview={bundle.is_preview}
    >
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-black/10 pb-6">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Shop</h1>
            <p className="mt-1 text-sm opacity-65">{products.length} product(s)</p>
          </div>

          <form action={`${basePath}/shop`} method="get" className="flex items-center gap-2">
            {effectivePreviewToken ? (
              <input type="hidden" name="preview" value={effectivePreviewToken} />
            ) : null}
            {sp.category ? <input type="hidden" name="category" value={sp.category} /> : null}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 opacity-45" />
              <input
                type="search"
                name="q"
                defaultValue={sp.q ?? ""}
                placeholder="Search products..."
                className="w-56 rounded-lg border border-black/15 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg px-4 py-2 text-xs font-semibold text-white"
              style={{ backgroundColor: doc.colors.primary }}
            >
              Search
            </button>
          </form>
        </div>

        {categories.length > 0 ? (
          <div className="mt-6 flex flex-wrap gap-2">
            <Link
              href={buildStorefrontHref(basePath, "/shop", effectivePreviewToken)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                !sp.category ? "border-transparent text-white" : "border-black/15 hover:border-black/40"
              }`}
              style={!sp.category ? { backgroundColor: doc.colors.primary } : undefined}
            >
              All
            </Link>
            {categories.map((cat) => {
              const active = sp.category === cat.slug;
              return (
                <Link
                  key={cat.slug}
                  href={buildStorefrontHref(basePath, `/categories/${cat.slug}`, effectivePreviewToken)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    active ? "border-transparent text-white" : "border-black/15 hover:border-black/40"
                  }`}
                  style={active ? { backgroundColor: doc.colors.primary } : undefined}
                >
                  {cat.name}
                </Link>
              );
            })}
          </div>
        ) : null}

        <div className="mt-8">
          <StorefrontProductGrid
            basePath={basePath}
            previewToken={effectivePreviewToken}
            products={products}
            primaryColor={doc.colors.primary}
            variant={
              bundle.theme_key === "fashion-boutique"
                ? "portrait"
                : bundle.theme_key === "grocery-food"
                  ? "compact"
                  : bundle.theme_key === "beauty-cosmetics"
                    ? "soft"
                    : bundle.theme_key === "electronics-store"
                      ? "tech"
                      : "minimal"
            }
          />
        </div>
      </div>
    </StorefrontShell>
  );
}
