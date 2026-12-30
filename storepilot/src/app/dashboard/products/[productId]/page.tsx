import { notFound } from "next/navigation";
import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { ProductEditorClient } from "@/app/dashboard/products/product-editor-client";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { getProductEditorData, listCategories } from "@/modules/catalog/service";

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ productId: string }>;
}) {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Edit Product
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const { productId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(productId)) {
    notFound();
  }

  const [editorData, categoriesRes] = await Promise.all([
    getProductEditorData(tenant.id, productId),
    listCategories(tenant.id),
  ]);

  if (!editorData.product) {
    notFound();
  }

  const canWrite = ["owner", "admin", "manager"].includes(tenant.role);
  const canDelete = ["owner", "admin"].includes(tenant.role);

  return (
    <ProductEditorClient
      tenantId={tenant.id}
      defaultCurrency={tenant.base_currency || "NGN"}
      canWrite={canWrite}
      canDelete={canDelete}
      product={editorData.product}
      categories={categoriesRes.data}
      images={editorData.images}
      variants={editorData.variants}
      inventory={editorData.inventory}
      digitalAssets={editorData.digitalAssets}
    />
  );
}
