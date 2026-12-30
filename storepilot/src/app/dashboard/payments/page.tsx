import Link from "next/link";
import { CreditCard } from "lucide-react";
import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { formatStorePrice } from "@/components/storefront/storefront-product-grid";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { getTenantPaymentsOverview } from "@/modules/commerce/service";

export default async function PaymentsPage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Payments
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const { payments, refunds, error } = await getTenantPaymentsOverview(tenant.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Payments
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Storefront payment transactions and refund records for {tenant.business_name}. Strictly
            separate from StorePilot subscription billing.
          </p>
        </div>
        <Link
          href="/dashboard/settings/commerce"
          className="rounded-xl bg-[#13382C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1b4b3b]"
        >
          Configure Paystack
        </Link>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      ) : null}

      {payments.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E3EFE8] text-[#13382C]">
            <CreditCard className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-slate-900">No payments yet</h2>
          <p className="mt-1 text-xs text-slate-500">
            Verified customer transactions will appear here once Paystack checkout is active.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-[#F6F8F6] text-xs font-medium text-slate-500">
              <tr>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Channel</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.map((p) => (
                <tr key={p.id} className="hover:bg-[#F6F8F6]/60">
                  <td className="px-4 py-3 font-mono text-xs text-slate-800">
                    {p.provider_reference}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/dashboard/orders/${p.order_id}`}
                      className="font-mono text-xs font-semibold text-[#13382C] hover:underline"
                    >
                      {p.order_number ?? "View order"}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-xs capitalize text-slate-600">
                    {p.channel ?? p.provider}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex rounded-md bg-[#E3EFE8] px-2 py-0.5 text-[11px] font-medium capitalize text-[#13382C]">
                      {p.status.replace(/_/g, " ")}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                    {new Date(p.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-right text-xs font-semibold text-slate-900 tabular-nums">
                    {formatStorePrice(p.amount_minor, p.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {refunds.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Recent refunds</h2>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-[#F6F8F6] font-medium text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Refund ref</th>
                  <th className="px-4 py-2.5">Reason</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {refunds.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-mono">{r.provider_refund_ref}</td>
                    <td className="px-4 py-2.5 text-slate-600">{r.reason ?? "—"}</td>
                    <td className="px-4 py-2.5 capitalize">{r.status}</td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                      {formatStorePrice(r.amount_minor, r.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
