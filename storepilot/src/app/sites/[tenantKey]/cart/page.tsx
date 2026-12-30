import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PausedStorefrontNotice } from "@/components/storefront/paused-storefront";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import {
  buildStorefrontMetadata,
  loadStorefrontForRequest,
  safeDecodeTenantKey,
} from "@/app/sites/[tenantKey]/_lib";
import { CartClient } from "@/app/sites/[tenantKey]/cart/cart-client";

interface PageProps {
  params: Promise<{ tenantKey: string }>;
  searchParams: Promise<{ preview?: string }>;
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const { tenantKey } = await params;
  const sp = await searchParams;
  const decodedKey = safeDecodeTenantKey(tenantKey);
  if (!decodedKey) return { title: "Store not found", robots: { index: false, follow: false } };
  const { bundle } = await loadStorefrontForRequest(decodedKey, sp.preview);
  return {
    ...buildStorefrontMetadata({ bundle, pageTitle: "Shopping Cart" }),
    robots: { index: false, follow: false },
  };
}

export default async function StorefrontCartPage({ params, searchParams }: PageProps) {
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
      <CartClient
        tenantKey={decodedKey}
        basePath={basePath}
        previewToken={effectivePreviewToken}
        primaryColor={doc.colors.primary}
      />
    </StorefrontShell>
  );
}
