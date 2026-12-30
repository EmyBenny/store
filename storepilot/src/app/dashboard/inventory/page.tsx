import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { InventoryClient } from "@/app/dashboard/inventory/inventory-client";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { listInventoryOverview } from "@/modules/catalog/service";

export default async function InventoryPage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Inventory
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const { items, movements } = await listInventoryOverview(tenant.id);
  const canWrite = ["owner", "admin", "manager"].includes(tenant.role);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Inventory
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Track available, reserved, and incoming stock with atomic adjustments and an immutable
          movement ledger for {tenant.business_name}.
        </p>
      </div>

      <InventoryClient
        tenantId={tenant.id}
        canWrite={canWrite}
        items={items}
        movements={movements}
      />
    </div>
  );
}
