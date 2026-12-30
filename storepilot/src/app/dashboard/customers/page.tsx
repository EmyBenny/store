import { UserCircle } from "lucide-react";
import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { formatStorePrice } from "@/components/storefront/storefront-product-grid";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { getTenantCustomersDirectory } from "@/modules/commerce/service";

export default async function CustomersPage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Customers
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const { data: customers, error } = await getTenantCustomersDirectory(
    tenant.id,
    tenant.base_currency,
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Customers
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Tenant-scoped customer directory derived from checkout orders for {tenant.business_name}.
        </p>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      ) : null}

      {customers.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E3EFE8] text-[#13382C]">
            <UserCircle className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-slate-900">No customers yet</h2>
          <p className="mt-1 text-xs text-slate-500">
            Customers are recorded automatically when they place an order on your storefront.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-[#F6F8F6] text-xs font-medium text-slate-500">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3 text-right">Orders</th>
                <th className="px-4 py-3 text-right">Net spent</th>
                <th className="px-4 py-3">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-[#F6F8F6]/60">
                  <td className="px-4 py-3">
                    <p className="text-xs font-medium text-slate-900">
                      {c.first_name} {c.last_name}
                    </p>
                    <p className="text-[11px] text-slate-500">{c.email}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{c.phone ?? "—"}</td>
                  <td className="px-4 py-3 text-right text-xs font-medium tabular-nums">
                    {c.order_count}
                  </td>
                  <td className="px-4 py-3 text-right text-xs font-semibold tabular-nums text-slate-900">
                    {formatStorePrice(c.total_spent_minor, c.currency)}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                    {new Date(c.created_at).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
