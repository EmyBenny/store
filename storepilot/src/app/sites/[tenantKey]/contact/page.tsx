import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Mail, MapPin, Phone } from "lucide-react";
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
  return buildStorefrontMetadata({ bundle, pageTitle: "Contact", canonicalPath: "/contact" });
}

export default async function StorefrontContactPage({ params, searchParams }: Props) {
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

  const addressLine = [
    bundle.address_json?.line1,
    bundle.address_json?.line2,
    bundle.address_json?.city,
    bundle.address_json?.state,
    bundle.address_json?.postal_code,
    bundle.address_json?.country,
  ]
    .filter(Boolean)
    .join(", ");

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
        <h1 className="text-3xl font-semibold tracking-tight">Contact {bundle.store_name}</h1>
        <p className="mt-3 text-sm opacity-75">
          Reach out to us directly for product questions, bulk orders, or support.
        </p>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {bundle.support_email ? (
            <div className="rounded-xl border border-black/10 bg-white p-5">
              <Mail className="h-5 w-5 opacity-60" />
              <p className="mt-3 text-xs font-medium uppercase tracking-wider opacity-55">Email</p>
              <a
                href={`mailto:${bundle.support_email}`}
                className="mt-1 block text-sm font-medium hover:underline"
              >
                {bundle.support_email}
              </a>
            </div>
          ) : null}
          {bundle.contact_phone ? (
            <div className="rounded-xl border border-black/10 bg-white p-5">
              <Phone className="h-5 w-5 opacity-60" />
              <p className="mt-3 text-xs font-medium uppercase tracking-wider opacity-55">Phone</p>
              <p className="mt-1 text-sm font-medium">{bundle.contact_phone}</p>
            </div>
          ) : null}
          {addressLine ? (
            <div className="rounded-xl border border-black/10 bg-white p-5 sm:col-span-2">
              <MapPin className="h-5 w-5 opacity-60" />
              <p className="mt-3 text-xs font-medium uppercase tracking-wider opacity-55">Address</p>
              <p className="mt-1 text-sm font-medium">{addressLine}</p>
            </div>
          ) : null}
        </div>

        {!bundle.support_email && !bundle.contact_phone && !addressLine ? (
          <div className="mt-8 rounded-xl border border-dashed border-black/15 p-6 text-sm opacity-70">
            This store has not added public contact details yet.
          </div>
        ) : null}
      </div>
    </StorefrontShell>
  );
}
