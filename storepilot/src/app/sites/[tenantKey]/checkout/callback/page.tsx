import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import {
  buildStorefrontMetadata,
  loadStorefrontForRequest,
  safeDecodeTenantKey,
} from "@/app/sites/[tenantKey]/_lib";
import { CallbackClient } from "@/app/sites/[tenantKey]/checkout/callback/callback-client";

interface PageProps {
  params: Promise<{ tenantKey: string }>;
  searchParams: Promise<{ ref?: string; reference?: string; order?: string; token?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { tenantKey } = await params;
  const decodedKey = safeDecodeTenantKey(tenantKey);
  if (!decodedKey) return { title: "Order Status", robots: { index: false, follow: false } };
  const { bundle } = await loadStorefrontForRequest(decodedKey, null);
  return {
    ...buildStorefrontMetadata({ bundle, pageTitle: "Payment Confirmation" }),
    robots: { index: false, follow: false },
  };
}

export default async function CheckoutCallbackPage({ params, searchParams }: PageProps) {
  const { tenantKey } = await params;
  const sp = await searchParams;
  const decodedKey = safeDecodeTenantKey(tenantKey);
  if (!decodedKey) notFound();

  const { bundle, doc } = await loadStorefrontForRequest(decodedKey, null);
  if (!bundle || !doc) notFound();

  const basePath = `/sites/${encodeURIComponent(decodedKey)}`;
  const reference = String(sp.reference ?? sp.ref ?? "").trim();

  return (
    <StorefrontShell
      basePath={basePath}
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
      <CallbackClient
        tenantKey={decodedKey}
        basePath={basePath}
        reference={reference}
        orderNumber={String(sp.order ?? "").trim()}
        lookupToken={String(sp.token ?? "").trim()}
        primaryColor={doc.colors.primary}
      />
    </StorefrontShell>
  );
}
