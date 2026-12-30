import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicLogoUrl } from "@/config/business";
import { PausedStorefrontNotice } from "@/components/storefront/paused-storefront";
import { ProductDetailClient } from "@/components/storefront/product-detail-client";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import {
  buildStorefrontMetadata,
  loadStorefrontForRequest,
  safeDecodeTenantKey,
} from "@/app/sites/[tenantKey]/_lib";
import { getPublicStorefrontProductDetail } from "@/modules/storefront/service";
import { minorToEditableMajor } from "@/lib/catalog/pricing";

interface ProductPageProps {
  params: Promise<{ tenantKey: string; slug: string }>;
  searchParams: Promise<{ preview?: string }>;
}

export async function generateMetadata({
  params,
  searchParams,
}: ProductPageProps): Promise<Metadata> {
  const { tenantKey, slug } = await params;
  const sp = await searchParams;
  const decodedKey = safeDecodeTenantKey(tenantKey);
  if (!decodedKey) return { title: "Store not found", robots: { index: false, follow: false } };

  const { bundle, effectivePreviewToken } = await loadStorefrontForRequest(decodedKey, sp.preview);
  const product = bundle
    ? await getPublicStorefrontProductDetail(decodedKey, slug, effectivePreviewToken)
    : null;

  return buildStorefrontMetadata({
    bundle,
    pageTitle: product?.seo_title || product?.name || "Product",
    pageDescription: product?.seo_description || product?.short_description || undefined,
    canonicalPath: `/products/${encodeURIComponent(slug)}`,
  });
}

export default async function StorefrontProductPage({ params, searchParams }: ProductPageProps) {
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

  const product = await getPublicStorefrontProductDetail(decodedKey, slug, effectivePreviewToken);
  if (!product) notFound();

  const basePath = `/sites/${encodeURIComponent(decodedKey)}`;
  const effectiveMinor =
    product.sale_price_minor && BigInt(product.sale_price_minor) < BigInt(product.price_minor)
      ? product.sale_price_minor
      : product.price_minor;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.short_description || product.description || undefined,
    sku: product.sku || undefined,
    brand: product.brand ? { "@type": "Brand", name: product.brand } : undefined,
    image: product.images
      .map((i) => getPublicLogoUrl(i.storage_path))
      .filter((u): u is string => Boolean(u)),
    offers: {
      "@type": "Offer",
      priceCurrency: product.currency,
      price: minorToEditableMajor(effectiveMinor),
      availability:
        product.stock_status === "out_of_stock"
          ? "https://schema.org/OutOfStock"
          : "https://schema.org/InStock",
    },
  };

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
      <script type="application/ld+json">
        {JSON.stringify(jsonLd).replace(/</g, "\\u003c")}
      </script>
      <ProductDetailClient
        basePath={basePath}
        previewToken={effectivePreviewToken}
        product={product}
        primaryColor={doc.colors.primary}
      />
    </StorefrontShell>
  );
}
