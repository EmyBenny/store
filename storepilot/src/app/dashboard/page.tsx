import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  Circle,
  ExternalLink,
  Settings,
  Store,
  UserPlus,
} from "lucide-react";
import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import {
  computeBusinessCompletion,
  formatAuditAction,
  getCategoryLabel,
  getPublicLogoUrl,
} from "@/config/business";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { getTenantMemberCount, getTenantRecentAuditLogs } from "@/modules/tenants/service";

export default async function DashboardOverviewPage() {
  const context = await requireAuthenticatedUser();
  const displayName = context.profile?.full_name || context.email;
  const activeTenant = context.activeTenant;

  if (!activeTenant) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Welcome, {displayName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Your merchant account is ready. Create a business workspace to get started.
          </p>
        </div>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const canReadAudit = activeTenant.role === "owner" || activeTenant.role === "admin";
  const [teamCount, auditRes] = await Promise.all([
    getTenantMemberCount(activeTenant.id),
    canReadAudit ? getTenantRecentAuditLogs(activeTenant.id, 6) : Promise.resolve({ data: [], error: null }),
  ]);

  const completion = computeBusinessCompletion(activeTenant, teamCount);
  const logoUrl = getPublicLogoUrl(activeTenant.logo_path);
  const previewPath = activeTenant.subdomain ? `/sites/${activeTenant.subdomain}` : null;

  return (
    <div className="space-y-8">
      {/* Header / Welcome */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="flex items-center gap-4 min-w-0">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={`${activeTenant.business_name} logo`}
              className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 bg-white object-cover"
            />
          ) : (
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-base font-semibold text-white">
              {activeTenant.business_name.trim().charAt(0).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 truncate">
              {activeTenant.business_name}
            </h1>
            <p className="mt-0.5 text-sm text-slate-600">
              {getCategoryLabel(activeTenant.category)}
              <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
              <span className="capitalize">{activeTenant.role}</span>
              <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
              <span>{activeTenant.base_currency}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {previewPath ? (
            <Link
              href={previewPath}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              View storefront
              <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
            </Link>
          ) : null}
          <Link
            href="/dashboard/settings"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-sm font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap"
          >
            Business settings
          </Link>
        </div>
      </div>

      {/* Real Workspace Summary Metrics */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Store status</p>
          <p className="mt-2 font-display text-xl font-semibold text-slate-900">
            {activeTenant.store_is_live ? "Live" : "Paused"}
          </p>
          <p className="mt-1 truncate font-mono text-xs text-slate-500">
            {activeTenant.primary_hostname ?? activeTenant.subdomain ?? "Not assigned"}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Setup progress</p>
          <p className="mt-2 font-display text-xl font-semibold text-slate-900 tabular-nums">
            {completion.percentage}%
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {completion.completedCount} of {completion.totalCount} steps complete
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Active team members</p>
          <p className="mt-2 font-display text-xl font-semibold text-slate-900 tabular-nums">
            {teamCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            <Link href="/dashboard/team" className="text-blue-700 hover:underline">
              Manage team
            </Link>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Connected businesses</p>
          <p className="mt-2 font-display text-xl font-semibold text-slate-900 tabular-nums">
            {context.memberships.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            <Link href="/onboarding" className="text-blue-700 hover:underline">
              Create another
            </Link>
          </p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Onboarding Checklist */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-2">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Setup checklist
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Progress is calculated directly from your saved business profile.
              </p>
            </div>
            <span className="text-sm font-semibold text-slate-900 tabular-nums">
              {completion.percentage}%
            </span>
          </div>

          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-blue-700 transition-all"
              style={{ width: `${completion.percentage}%` }}
            />
          </div>

          <ul className="mt-5 divide-y divide-slate-100">
            {completion.items.map((item) => (
              <li key={item.key} className="flex items-center justify-between gap-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  {item.completed ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-slate-300" />
                  )}
                  <span
                    className={`text-sm truncate ${
                      item.completed ? "text-slate-500 line-through" : "font-medium text-slate-800"
                    }`}
                  >
                    {item.label}
                  </span>
                </div>
                {!item.completed ? (
                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                  >
                    Complete
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                ) : (
                  <span className="text-xs text-slate-400">Done</span>
                )}
              </li>
            ))}
          </ul>
        </section>

        {/* Quick Actions */}
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Quick actions
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Common workspace tasks for your business.
          </p>

          <div className="mt-4 space-y-2">
            <Link
              href="/dashboard/store"
              className="flex items-center gap-3 rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors"
            >
              <Store className="h-4 w-4 text-slate-500" />
              Manage store identity
            </Link>
            <Link
              href="/dashboard/team"
              className="flex items-center gap-3 rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors"
            >
              <UserPlus className="h-4 w-4 text-slate-500" />
              Invite team members
            </Link>
            <Link
              href="/dashboard/settings"
              className="flex items-center gap-3 rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors"
            >
              <Settings className="h-4 w-4 text-slate-500" />
              Upload logo & settings
            </Link>
          </div>
        </section>
      </div>

      {/* Commerce Modules Status (Honest — No Fabricated Metrics) */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Store sales & catalog metrics
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">
          Products, inventory, orders, customers, and merchant-owned Paystack checkout are
          scheduled for upcoming phases. No simulated sales numbers are shown here.
        </p>
        <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-4">
          {[
            { label: "Products", href: "/dashboard/coming-soon/products" },
            { label: "Orders", href: "/dashboard/coming-soon/orders" },
            { label: "Customers", href: "/dashboard/coming-soon/customers" },
            { label: "Inventory", href: "/dashboard/coming-soon/inventory" },
          ].map((mod) => (
            <Link
              key={mod.label}
              href={mod.href}
              className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-4 hover:border-slate-400 transition-colors"
            >
              <p className="text-xs font-medium text-slate-600">{mod.label}</p>
              <p className="mt-1 text-sm font-medium text-slate-400">Coming soon</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Recent Workspace Activity (Real Audit Logs) */}
      {canReadAudit ? (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Recent workspace activity
            </h2>
            <span className="text-xs text-slate-500">Audit log</span>
          </div>

          {auditRes.error ? (
            <p className="mt-4 text-sm text-slate-500">{auditRes.error}</p>
          ) : auditRes.data.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No workspace activity recorded yet.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {auditRes.data.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-col justify-between gap-1 py-3 text-sm sm:flex-row sm:items-center"
                >
                  <span className="font-medium text-slate-800">
                    {formatAuditAction(entry.action)}
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {new Date(entry.created_at).toLocaleString("en-NG", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
