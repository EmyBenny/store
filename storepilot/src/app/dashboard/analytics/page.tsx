import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { formatStorePrice } from "@/components/storefront/storefront-product-grid";
import { computeBusinessCompletion } from "@/config/business";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { getTenantSalesSummary } from "@/modules/commerce/service";
import { getTenantMemberCount, getTenantRecentAuditLogs } from "@/modules/tenants/service";

export default async function AnalyticsPage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Analytics
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const canReadAudit = tenant.role === "owner" || tenant.role === "admin";
  const [teamCount, auditRes, sales] = await Promise.all([
    getTenantMemberCount(tenant.id),
    canReadAudit ? getTenantRecentAuditLogs(tenant.id, 25) : Promise.resolve({ data: [], error: null }),
    getTenantSalesSummary(tenant.id),
  ]);

  const completion = computeBusinessCompletion(tenant, teamCount);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Analytics
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Live sales, order, customer, and workspace metrics for {tenant.business_name}.
        </p>
      </div>

      {/* Real commerce metrics */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Gross revenue</p>
          <p className="mt-2 font-display text-2xl font-semibold text-slate-900 tabular-nums">
            {formatStorePrice(sales.grossRevenueMinor, tenant.base_currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {sales.paidOrders} paid {sales.paidOrders === 1 ? "order" : "orders"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Net revenue</p>
          <p className="mt-2 font-display text-2xl font-semibold text-[#13382C] tabular-nums">
            {formatStorePrice(sales.netRevenueMinor, tenant.base_currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Refunded: {formatStorePrice(sales.totalRefundedMinor, tenant.base_currency)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total orders</p>
          <p className="mt-2 font-display text-2xl font-semibold text-slate-900 tabular-nums">
            {sales.totalOrders}
          </p>
          <p className="mt-1 text-xs text-slate-500">All checkout records</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Customers</p>
          <p className="mt-2 font-display text-2xl font-semibold text-slate-900 tabular-nums">
            {sales.customerCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Tenant customer directory</p>
        </div>
      </section>

      {/* Workspace metrics */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Profile completion</p>
          <p className="mt-2 font-display text-2xl font-semibold text-slate-900 tabular-nums">
            {completion.percentage}%
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {completion.completedCount} of {completion.totalCount} checklist items
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Active team members</p>
          <p className="mt-2 font-display text-2xl font-semibold text-slate-900 tabular-nums">
            {teamCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Verified active memberships</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Recent audit events</p>
          <p className="mt-2 font-display text-2xl font-semibold text-slate-900 tabular-nums">
            {canReadAudit ? auditRes.data.length : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {canReadAudit ? "Last 25 recorded events" : "Owner or admin access required"}
          </p>
        </div>
      </section>
    </div>
  );
}
