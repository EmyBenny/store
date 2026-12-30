import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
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

interface CategoryPageProps {
  params: Promise<{ tenantKey: string; slug: string }>;
  searchParams: Promise<{ preview?: string }>;
}

export async function generateMetadata({
  params,
  searchParams,
}: CategoryPageProps): Promise<Metadata> {
  const { tenantKey, slug } = await params;
  const sp = await searchParams;
  const decodedKey = safeDecodeTenantKey(tenantKey);
  if (!decodedKey) return { title: "Store not found", robots: { index: false, follow: false } };
  const { bundle } = await loadStorefrontForRequest(decodedKey, sp.preview);
  const categories = await getPublicStorefrontCategories(decodedKey, sp.preview);
  const cat = categories.find((c) => c.slug === slug);
  return buildStorefrontMetadata({
    bundle,
    pageTitle: cat?.name ?? "Category",
    pageDescription: cat?.description ?? undefined,
    canonicalPath: `/categories/${encodeURIComponent(slug)}`,
  });
}

export default async function StorefrontCategoryPage({
  params,
  searchParams,
}: CategoryPageProps) {
  const { tenantKey, slug } = await params;
  const sp = await searchParams;
  const decodedKey = safeDecodeTenantKey(tenantKey);
  if (!decodedKey) notFound();

  const { bundle, doc, effectivePreviewToken } = await loadStorefrontForRequest(
    decodedKey,
    sp.preview,
  );
  if (!bundle || !doc) notFound();
  if (bundle.availability !== "live" && !bundle.is_preview) return <PausedStorefrontNotice />;

  const [categories, products] = await Promise.all([
    getPublicStorefrontCategories(decodedKey, effectivePreviewToken),
    getPublicStorefrontProducts(decodedKey, {
      categorySlug: slug,
      previewToken: effectivePreviewToken,
      limit: 60,
    }),
  ]);

  const category = categories.find((c) => c.slug === slug);
  if (!category) notFound();

  const basePath = `/sites/${encodeURIComponent(decodedKey)}`;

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
        <div className="border-b border-black/10 pb-6">
          <Link
            href={buildStorefrontHref(basePath, "/shop", effectivePreviewToken)}
            className="text-xs font-medium opacity-65 hover:underline"
          >
            &larr; All products
          </Link>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{category.name}</h1>
          {category.description ? (
            <p className="mt-2 max-w-2xl text-sm opacity-75">{category.description}</p>
          ) : null}
        </div>

        <div className="mt-8">
          <StorefrontProductGrid
            basePath={basePath}
            previewToken={effectivePreviewToken}
            products={products}
            primaryColor={doc.colors.primary}
          />
        </div>
      </div>
    </StorefrontShell>
  );
}
