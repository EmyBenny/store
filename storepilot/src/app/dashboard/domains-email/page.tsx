import { Globe, MailCheck } from "lucide-react";
import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { requireAuthenticatedUser } from "@/modules/auth/service";

export default async function DomainsEmailPage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Domains & Email
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Domains & Email
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Your free StorePilot subdomain is active. Custom domain connection and business email
          DNS guides are planned for an upcoming phase.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <p className="text-xs font-medium text-slate-500">Active free subdomain</p>
        <p className="mt-1.5 font-mono text-base font-medium text-slate-900 break-all">
          {tenant.primary_hostname ?? tenant.subdomain ?? "—"}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Managed automatically by StorePilot · Always free on your workspace.
        </p>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6">
          <div className="flex items-start gap-3">
            <Globe className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" />
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Connect an existing custom domain
              </h2>
              <p className="mt-1 text-xs font-medium text-slate-500">Planned</p>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                Attach a domain you already own with DNS ownership verification and automatic SSL
                provisioning. Domain purchasing/resale is deferred behind provider-independent
                adapter interfaces.
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6">
          <div className="flex items-start gap-3">
            <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" />
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Preserve existing business email
              </h2>
              <p className="mt-1 text-xs font-medium text-slate-500">Planned</p>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                StorePilot will preserve your existing MX, SPF, DKIM, and DMARC records for Zoho
                Mail, Google Workspace, Microsoft 365, and other external email providers.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
