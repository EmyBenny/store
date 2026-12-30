import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { CategoriesClient } from "@/app/dashboard/categories/categories-client";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { listCategories } from "@/modules/catalog/service";

export default async function CategoriesPage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Categories
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const res = await listCategories(tenant.id);
  const canWrite = ["owner", "admin", "manager"].includes(tenant.role);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Categories
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Organise products into tenant-specific parent and child categories for{" "}
          {tenant.business_name}.
        </p>
      </div>

      <CategoriesClient tenantId={tenant.id} canWrite={canWrite} categories={res.data} />
    </div>
  );
}
