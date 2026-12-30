import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PausedStorefrontNotice } from "@/components/storefront/paused-storefront";
import { ThemeRenderer } from "@/components/storefront/theme-renderer";
import { buildStorefrontMetadata, loadStorefrontForRequest } from "@/app/sites/[tenantKey]/_lib";
import {
  getPublicStorefrontCategories,
  getPublicStorefrontProducts,
} from "@/modules/storefront/service";

interface StorefrontPageProps {
  params: Promise<{ tenantKey: string }>;
  searchParams: Promise<{ preview?: string }>;
}

function safeDecodeKey(raw: string): string | null {
  try {
    const decoded = decodeURIComponent(raw).trim().toLowerCase();
    return decoded.length > 0 ? decoded : null;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
  searchParams,
}: StorefrontPageProps): Promise<Metadata> {
  const { tenantKey } = await params;
  const sp = await searchParams;
  const decodedKey = safeDecodeKey(tenantKey);
  if (!decodedKey) return { title: "Store not found", robots: { index: false, follow: false } };

  const { bundle } = await loadStorefrontForRequest(decodedKey, sp.preview);
  return buildStorefrontMetadata({ bundle, canonicalPath: "/" });
}

export default async function StorefrontHomePage({
  params,
  searchParams,
}: StorefrontPageProps) {
  const { tenantKey } = await params;
  const sp = await searchParams;
  const decodedKey = safeDecodeKey(tenantKey);

  if (!decodedKey) {
    notFound();
  }

  const { bundle, doc, effectivePreviewToken } = await loadStorefrontForRequest(
    decodedKey,
    sp.preview,
  );

  if (!bundle || !doc) {
    notFound();
  }

  if (bundle.availability !== "live" && !bundle.is_preview) {
    // Render inline without redirecting to internal /sites/* paths (F7).
    return <PausedStorefrontNotice />;
  }

  const [categories, products] = await Promise.all([
    getPublicStorefrontCategories(decodedKey, effectivePreviewToken),
    getPublicStorefrontProducts(decodedKey, {
      previewToken: effectivePreviewToken,
      limit: 12,
    }),
  ]);

  return (
    <ThemeRenderer
      basePath={`/sites/${encodeURIComponent(decodedKey)}`}
      previewToken={effectivePreviewToken}
      storeName={bundle.store_name}
      businessName={bundle.business_name}
      logoPath={bundle.logo_path}
      supportEmail={bundle.support_email}
      contactPhone={bundle.contact_phone}
      address={bundle.address_json}
      themeKey={bundle.theme_key}
      doc={doc}
      categories={categories}
      products={products}
      isPreview={bundle.is_preview}
    />
  );
}
