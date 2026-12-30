import type { Metadata } from "next";
import { getPublicLogoUrl } from "@/config/business";
import { mergeStorefrontDocument } from "@/modules/storefront/schemas";
import {
  getAuthenticatedMemberPreviewBundle,
  getStorefrontBundle,
} from "@/modules/storefront/service";
import type { PublicStorefrontBundle, StorefrontDocument } from "@/types/storefront";

export function safeDecodeTenantKey(raw: string): string | null {
  try {
    const decoded = decodeURIComponent(raw).trim().toLowerCase();
    return decoded.length > 0 ? decoded : null;
  } catch {
    return null;
  }
}

export async function loadStorefrontForRequest(
  decodedKey: string,
  previewParam?: string | null,
): Promise<{
  bundle: PublicStorefrontBundle | null;
  doc: StorefrontDocument | null;
  effectivePreviewToken: string | null;
}> {
  const token = previewParam?.trim() || null;

  if (token) {
    const previewBundle = await getStorefrontBundle(decodedKey, token);
    if (previewBundle) {
      return {
        bundle: previewBundle,
        doc: mergeStorefrontDocument(
          previewBundle.theme_key,
          previewBundle.config,
          previewBundle.store_name,
        ),
        effectivePreviewToken: token,
      };
    }
  }

  let bundle = await getStorefrontBundle(decodedKey, null);
  if (!bundle) {
    bundle = await getAuthenticatedMemberPreviewBundle(decodedKey);
  }

  if (!bundle) {
    return { bundle: null, doc: null, effectivePreviewToken: null };
  }

  return {
    bundle,
    doc: mergeStorefrontDocument(bundle.theme_key, bundle.config, bundle.store_name),
    effectivePreviewToken: null,
  };
}

export function buildStorefrontMetadata(params: {
  bundle: PublicStorefrontBundle | null;
  pageTitle?: string;
  pageDescription?: string;
  canonicalPath?: string;
}): Metadata {
  const { bundle, pageTitle, pageDescription, canonicalPath } = params;
  if (!bundle) {
    return {
      title: "Store not found",
      robots: { index: false, follow: false },
    };
  }

  const shouldIndex = bundle.availability === "live" && !bundle.is_preview;
  const title = pageTitle
    ? `${pageTitle} | ${bundle.store_name}`
    : bundle.seo_title || bundle.store_name;
  const description = pageDescription || bundle.seo_description || undefined;
  const faviconUrl = bundle.favicon_path ? getPublicLogoUrl(bundle.favicon_path) : null;
  const canonicalUrl =
    shouldIndex && bundle.canonical_hostname
      ? `https://${bundle.canonical_hostname}${canonicalPath ?? ""}`
      : undefined;

  return {
    title,
    description,
    robots: shouldIndex ? { index: true, follow: true } : { index: false, follow: false },
    alternates: canonicalUrl ? { canonical: canonicalUrl } : undefined,
    icons: faviconUrl ? { icon: faviconUrl } : undefined,
    openGraph: {
      title,
      description,
      type: "website",
    },
  };
}
