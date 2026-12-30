import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PausedStorefrontNotice } from "@/components/storefront/paused-storefront";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import {
  buildStorefrontMetadata,
  loadStorefrontForRequest,
  safeDecodeTenantKey,
} from "@/app/sites/[tenantKey]/_lib";
import { CheckoutClient } from "@/app/sites/[tenantKey]/checkout/checkout-client";
import { getPublicCheckoutConfig, resolveStorefrontTenantByKey } from "@/modules/commerce/service";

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
    ...buildStorefrontMetadata({ bundle, pageTitle: "Checkout" }),
    robots: { index: false, follow: false },
  };
}

export default async function StorefrontCheckoutPage({ params, searchParams }: PageProps) {
  const { tenantKey } = await params;
  const sp = await searchParams;
  const decodedKey = safeDecodeTenantKey(tenantKey);
  if (!decodedKey) notFound();

  const [{ bundle, doc, effectivePreviewToken }, tenant] = await Promise.all([
    loadStorefrontForRequest(decodedKey, sp.preview),
    resolveStorefrontTenantByKey(decodedKey),
  ]);
  if (!bundle || !doc || !tenant) notFound();
  if (bundle.availability !== "live" && !bundle.is_preview) return <PausedStorefrontNotice />;

  const config = await getPublicCheckoutConfig(tenant.tenantId);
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
      <CheckoutClient
        tenantKey={decodedKey}
        basePath={basePath}
        previewToken={effectivePreviewToken}
        primaryColor={doc.colors.primary}
        paymentConfigured={config.paymentConfigured}
        shippingMethods={config.shippingMethods}
        taxSettings={config.taxSettings}
      />
    </StorefrontShell>
  );
}
