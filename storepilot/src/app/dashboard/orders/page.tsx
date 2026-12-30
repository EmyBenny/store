import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { getTenantOrders } from "@/modules/commerce/service";
import { OrdersClient } from "@/app/dashboard/orders/orders-client";

export default async function OrdersPage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Orders
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const { data: orders, error } = await getTenantOrders(tenant.id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Orders
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage customer orders, payment confirmations, fulfilment, and refunds for{" "}
          {tenant.business_name}.
        </p>
      </div>
      <OrdersClient orders={orders} error={error} />
    </div>
  );
}
