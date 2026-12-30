import { Alert } from "@/components/ui/alert";
import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { createMoney, formatMoney, isSupportedCurrency } from "@/lib/money";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { getTenantSubscription } from "@/modules/tenants/service";

function formatPlanPrice(minorString: string, currency: string): string {
  const amount = BigInt(minorString);
  if (amount === 0n) return "Free";
  if (isSupportedCurrency(currency)) {
    return formatMoney(createMoney(amount, currency));
  }
  return `${currency} ${minorString}`;
}

export default async function BillingPage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Subscription & Billing
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const canViewBilling = tenant.role === "owner" || tenant.role === "admin";
  const subRes = canViewBilling
    ? await getTenantSubscription(tenant.id)
    : { data: null, error: null };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Subscription & Billing
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Current StorePilot platform plan for {tenant.business_name}. Subscription billing is
          kept completely separate from your future customer sales payments.
        </p>
      </div>

      {!canViewBilling ? (
        <Alert tone="info">
          Only business owners and admins can view subscription and billing details.
        </Alert>
      ) : subRes.error ? (
        <Alert tone="error">{subRes.error}</Alert>
      ) : !subRes.data ? (
        <Alert tone="info">
          No active subscription record was found for this business. Confirm your Supabase seed
          plans and migrations are applied.
        </Alert>
      ) : (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-xs font-medium text-slate-500">Current plan</p>
              <p className="mt-1.5 font-display text-xl font-semibold text-slate-900">
                {subRes.data.plan_name}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 capitalize">
                Code: <span className="font-mono">{subRes.data.plan_code}</span>
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-500">Price ({subRes.data.billing_interval})</p>
              <p className="mt-1.5 font-display text-xl font-semibold text-slate-900 tabular-nums">
                {formatPlanPrice(
                  subRes.data.billing_interval === "annual"
                    ? subRes.data.annual_price_minor
                    : subRes.data.monthly_price_minor,
                  subRes.data.currency,
                )}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">{subRes.data.currency} · Read-only</p>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-500">Lifecycle status</p>
              <p className="mt-1.5 text-sm font-semibold text-slate-900 capitalize">
                {subRes.data.status.replace(/_/g, " ")}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-500">Current period start</p>
              <p className="mt-1.5 text-sm text-slate-800 tabular-nums">
                {subRes.data.current_period_start
                  ? new Date(subRes.data.current_period_start).toLocaleDateString("en-NG", {
                      dateStyle: "medium",
                    })
                  : "—"}
              </p>
            </div>
          </div>

          <div className="mt-6 border-t border-slate-100 pt-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Plan limits
            </h2>
            <dl className="mt-3 grid gap-3 sm:grid-cols-3">
              {Object.entries(subRes.data.limits_json).length === 0 ? (
                <p className="text-xs text-slate-500">Standard Free plan defaults apply.</p>
              ) : (
                Object.entries(subRes.data.limits_json).map(([key, value]) => (
                  <div key={key} className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                    <dt className="text-xs text-slate-500">{key.replace(/_/g, " ")}</dt>
                    <dd className="mt-0.5 text-sm font-medium text-slate-900 tabular-nums">
                      {String(value)}
                    </dd>
                  </div>
                ))
              )}
            </dl>
          </div>
        </section>
      )}

      <section className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6">
        <h2 className="font-display text-sm font-semibold text-slate-900">
          Plan upgrades & billing checkout
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          Self-service plan upgrades and automated renewals are planned for a future phase. No
          payment cards are collected or processed in Phase 3.
        </p>
      </section>
    </div>
  );
}
