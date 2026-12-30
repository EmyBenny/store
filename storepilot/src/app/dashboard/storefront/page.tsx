import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { StorefrontBuilderClient } from "@/app/dashboard/storefront/storefront-builder-client";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { listCategories, listProducts } from "@/modules/catalog/service";
import { mergeStorefrontDocument } from "@/modules/storefront/schemas";
import { getTenantStorefrontConfig } from "@/modules/storefront/service";
import type { PublicStorefrontCategory, PublicStorefrontProduct } from "@/types/storefront";

export default async function StorefrontBuilderPage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant || !tenant.store_id) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Storefront Builder
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const [configRes, categoriesRes, productsRes] = await Promise.all([
    getTenantStorefrontConfig(tenant.id, tenant.store_id),
    listCategories(tenant.id),
    listProducts(tenant.id, { sort: "newest" }),
  ]);

  const config = configRes.data;
  const themeKey = config?.theme_key ?? "modern-minimal";
  const initialDoc = mergeStorefrontDocument(
    themeKey,
    config?.draft_config,
    tenant.store_name || tenant.business_name,
  );

  const previewCategories: PublicStorefrontCategory[] = categoriesRes.data
    .filter((c) => c.is_visible)
    .map((c) => ({
      slug: c.slug,
      name: c.name,
      description: c.description,
      image_path: c.image_path,
      parent_slug: null,
      product_count: c.product_count,
    }));

  const previewProducts: PublicStorefrontProduct[] = productsRes.data
    .filter((p) => p.status !== "archived" && p.is_visible)
    .slice(0, 8)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      short_description: p.short_description,
      product_type: p.product_type,
      brand: p.brand,
      category_slug: null,
      category_name: p.category_name,
      price_minor: p.price_minor,
      sale_price_minor: p.sale_price_minor,
      currency: p.currency,
      is_featured: p.is_featured,
      has_variants: p.has_variants,
      primary_image_path: p.primary_image_path,
      stock_status: p.stock_status,
    }));

  const canEdit = ["owner", "admin", "manager"].includes(tenant.role);
  const canPublish = ["owner", "admin"].includes(tenant.role);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Storefront Builder
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Choose a theme, customize branding and policies, preview live changes, and publish when
          ready.
        </p>
      </div>

      <StorefrontBuilderClient
        tenantId={tenant.id}
        storeId={tenant.store_id}
        storeName={tenant.store_name || tenant.business_name}
        businessName={tenant.business_name}
        subdomain={tenant.subdomain || tenant.slug}
        logoPath={tenant.logo_path}
        supportEmail={tenant.support_email}
        contactPhone={tenant.contact_phone}
        address={tenant.address_json}
        canEdit={canEdit}
        canPublish={canPublish}
        publicationStatus={config?.publication_status ?? "draft"}
        publishedVersion={config?.published_version ?? 0}
        initialThemeKey={themeKey}
        initialDoc={initialDoc}
        initialSeoTitle={config?.seo_title ?? ""}
        initialSeoDescription={config?.seo_description ?? ""}
        initialFaviconPath={config?.favicon_path ?? null}
        previewCategories={previewCategories}
        previewProducts={previewProducts}
      />
    </div>
  );
}
