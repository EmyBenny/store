import { Alert } from "@/components/ui/alert";
import { AdminShell } from "@/components/layouts/admin-shell";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requirePlatformAdmin } from "@/modules/auth/service";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const context = await requirePlatformAdmin();
  const supabase = await createSupabaseServerClient();

  const [tenantsRes, storesRes, plansRes] = await Promise.all([
    supabase.from("tenants").select("id", { count: "exact", head: true }),
    supabase.from("stores").select("id", { count: "exact", head: true }),
    supabase.from("subscription_plans").select("code, name, currency"),
  ]);

  const queryErrors: string[] = [];
  if (tenantsRes.error) queryErrors.push("Could not load merchant count.");
  if (storesRes.error) queryErrors.push("Could not load store count.");
  if (plansRes.error) queryErrors.push("Could not load subscription plans.");

  return (
    <AdminShell context={context}>
      <div className="space-y-8">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
            Platform Overview
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Super-admin view protected by separate role verification and two-factor
            authentication.
          </p>
        </div>

        {queryErrors.length > 0 ? (
          <Alert tone="error" className="border-red-900/60 bg-red-950/60 text-red-200">
            {queryErrors.join(" ")} Check database permissions and try refreshing.
          </Alert>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-xs text-slate-400">Registered merchants</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
              {tenantsRes.error ? "—" : (tenantsRes.count ?? 0)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-xs text-slate-400">Active store records</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
              {storesRes.error ? "—" : (storesRes.count ?? 0)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-xs text-slate-400">Configured plans</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
              {plansRes.error ? "—" : (plansRes.data?.length ?? 0)}
            </p>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
