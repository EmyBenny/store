import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { ProductsClient } from "@/app/dashboard/products/products-client";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { listCategories, listProducts } from "@/modules/catalog/service";

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; category?: string; sort?: string }>;
}) {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Products
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const sp = await searchParams;
  const sort =
    sp.sort === "name_asc" || sp.sort === "price_asc" || sp.sort === "price_desc"
      ? sp.sort
      : "newest";

  const [productsRes, categoriesRes] = await Promise.all([
    listProducts(tenant.id, {
      search: sp.q,
      status: sp.status,
      categoryId: sp.category,
      sort,
    }),
    listCategories(tenant.id),
  ]);

  const canWrite = ["owner", "admin", "manager"].includes(tenant.role);
  const canDelete = ["owner", "admin"].includes(tenant.role);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Products
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage physical and digital products, pricing in minor units, media, variants, and
          visibility for {tenant.business_name}.
        </p>
      </div>

      <ProductsClient
        tenantId={tenant.id}
        canWrite={canWrite}
        canDelete={canDelete}
        products={productsRes.data}
        categories={categoriesRes.data}
        initialSearch={sp.q ?? ""}
        initialStatus={sp.status ?? ""}
        initialCategoryId={sp.category ?? ""}
        initialSort={sort}
      />
    </div>
  );
}
