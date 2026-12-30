import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { ProductEditorClient } from "@/app/dashboard/products/product-editor-client";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { listCategories } from "@/modules/catalog/service";

export default async function NewProductPage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Add Product
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const categoriesRes = await listCategories(tenant.id);
  const canWrite = ["owner", "admin", "manager"].includes(tenant.role);

  return (
    <ProductEditorClient
      tenantId={tenant.id}
      defaultCurrency={tenant.base_currency || "NGN"}
      canWrite={canWrite}
      canDelete={false}
      product={null}
      categories={categoriesRes.data}
      images={[]}
      variants={[]}
      inventory={[]}
      digitalAssets={[]}
    />
  );
}
