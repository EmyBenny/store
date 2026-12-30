import { NextResponse } from "next/server";
import { safeDecodeTenantKey } from "@/app/sites/[tenantKey]/_lib";
import {
  getPublicStorefrontCategories,
  getPublicStorefrontProducts,
  getStorefrontBundle,
} from "@/modules/storefront/service";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ tenantKey: string }> },
) {
  const { tenantKey } = await context.params;
  const decodedKey = safeDecodeTenantKey(tenantKey);
  if (!decodedKey) {
    return new NextResponse("Not found", { status: 404 });
  }

  const bundle = await getStorefrontBundle(decodedKey, null);
  if (!bundle || bundle.availability !== "live" || bundle.is_preview) {
    return new NextResponse("Not found", { status: 404 });
  }

  const origin = bundle.canonical_hostname
    ? `https://${bundle.canonical_hostname}`
    : `https://${decodedKey}`;

  const [categories, products] = await Promise.all([
    getPublicStorefrontCategories(decodedKey, null),
    getPublicStorefrontProducts(decodedKey, { limit: 200 }),
  ]);

  const staticPaths = ["/", "/shop", "/about", "/contact", "/privacy", "/terms", "/shipping"];
  const urls = [
    ...staticPaths.map((p) => `${origin}${p}`),
    ...categories.map((c) => `${origin}/categories/${encodeURIComponent(c.slug)}`),
    ...products.map((p) => `${origin}/products/${encodeURIComponent(p.slug)}`),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((loc) => `  <url><loc>${escapeXml(loc)}</loc></url>`)
    .join("\n")}\n</urlset>`;

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
