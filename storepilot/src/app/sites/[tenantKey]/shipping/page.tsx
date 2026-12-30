import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PausedStorefrontNotice } from "@/components/storefront/paused-storefront";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import {
  buildStorefrontMetadata,
  loadStorefrontForRequest,
  safeDecodeTenantKey,
} from "@/app/sites/[tenantKey]/_lib";

interface Props {
  params: Promise<{ tenantKey: string }>;
  searchParams: Promise<{ preview?: string }>;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { tenantKey } = await params;
  const sp = await searchParams;
  const decodedKey = safeDecodeTenantKey(tenantKey);
  if (!decodedKey) return { title: "Store not found", robots: { index: false, follow: false } };
  const { bundle } = await loadStorefrontForRequest(decodedKey, sp.preview);
  return buildStorefrontMetadata({
    bundle,
    pageTitle: "Shipping & Returns",
    canonicalPath: "/shipping",
  });
}

export default async function StorefrontShippingPage({ params, searchParams }: Props) {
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

  return (
    <StorefrontShell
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
      isPreview={bundle.is_preview}
    >
      <div className="mx-auto max-w-3xl px-5 py-16 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">Shipping &amp; Returns</h1>
        <p className="mt-6 whitespace-pre-line text-sm leading-relaxed opacity-80">
          {doc.policies.shippingReturns.trim() ||
            `${bundle.store_name} has not published a custom shipping and returns policy yet. Please contact the store for delivery details.`}
        </p>
      </div>
    </StorefrontShell>
  );
}
