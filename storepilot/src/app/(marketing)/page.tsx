import Link from "next/link";
import { MarketingHeader } from "@/components/layouts/marketing-header";
import { PLAN_CATALOG } from "@/config/plans";
import { formatMoney } from "@/lib/money";

const CAPABILITIES = [
  {
    number: "01",
    title: "Independent multi-tenant storefronts",
    description:
      "Every merchant receives a dedicated workspace, isolated database access, and a free StorePilot subdomain ready for physical and digital goods.",
  },
  {
    number: "02",
    title: "Direct merchant-owned payments",
    description:
      "Connect your own Paystack account so customer order payouts settle directly to your business bank account rather than pooling on the platform.",
  },
  {
    number: "03",
    title: "Bring your own domain and email",
    description:
      "Connect domains you already own without disrupting existing Google Workspace, Microsoft 365, Zoho Mail, or custom MX records.",
  },
  {
    number: "04",
    title: "Strict role and data isolation",
    description:
      "PostgreSQL Row Level Security protects every merchant account, with separate Owner, Admin, Manager, Staff, and Platform Admin controls.",
  },
];

export default function MarketingHomePage() {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <MarketingHeader />

      <main>
        <section className="mx-auto max-w-6xl px-6 pb-20 pt-20 md:pt-28">
          <p className="text-sm font-medium text-blue-700">
            StorePilot by Benny Digital Access
          </p>
          <h1 className="mt-4 max-w-3xl font-display text-[clamp(2.25rem,4vw,3.75rem)] font-semibold leading-[1.1] tracking-tight text-slate-900">
            Everything your business needs to sell online.
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-slate-600 md:text-lg">
            Launch an independent storefront in Nigeria or internationally with direct
            merchant payments, custom domain verification, and full data isolation inside
            one clean platform.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-4">
            <Link
              href="/register"
              className="inline-flex h-11 items-center justify-center rounded-lg bg-blue-700 px-6 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
            >
              Create your free store
            </Link>
            <Link
              href="/login"
              className="inline-flex h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-6 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              Sign in to dashboard
            </Link>
          </div>
        </section>

        <section
          id="capabilities"
          className="border-t border-slate-200 bg-slate-50 py-20"
        >
          <div className="mx-auto max-w-6xl px-6">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
              Built for real multi-tenant commerce
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 md:text-base">
              Every architectural layer keeps merchant operations separated, auditable,
              and ready for international scale.
            </p>

            <div className="mt-12 grid gap-8 md:grid-cols-2">
              {CAPABILITIES.map((item) => (
                <div
                  key={item.number}
                  className="border-t border-slate-200 pt-6"
                >
                  <p className="font-mono text-xs text-slate-500 tabular-nums">
                    {item.number}
                  </p>
                  <h3 className="mt-2 font-display text-lg font-semibold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="domains" className="border-t border-slate-200 bg-white py-20">
          <div className="mx-auto max-w-6xl px-6">
            <div className="grid gap-12 md:grid-cols-2 md:items-start">
              <div>
                <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
                  Keep your existing business email untouched
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-slate-600 md:text-base">
                  Domain registration, website hosting, and business email are modelled as
                  three independent services. When connecting an existing domain, StorePilot
                  inspects your DNS records first and never overwrites MX, SPF, DKIM, or
                  DMARC records without your explicit approval.
                </p>
              </div>
              <div className="divide-y divide-slate-200 border-y border-slate-200 text-sm">
                <div className="flex items-baseline justify-between gap-4 py-4">
                  <span className="font-medium text-slate-900">Free subdomain</span>
                  <span className="font-mono text-xs text-slate-600">
                    yourstore.storepilot.com
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-4">
                  <span className="font-medium text-slate-900">Custom domains</span>
                  <span className="text-slate-600">BYO DNS verification</span>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-4">
                  <span className="font-medium text-slate-900">External email</span>
                  <span className="text-slate-600">
                    Google Workspace · Microsoft 365 · Zoho
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-4">
                  <span className="font-medium text-slate-900">Base currency</span>
                  <span className="font-mono text-xs text-slate-600">
                    NGN default · ISO 4217 ready
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="plans" className="border-t border-slate-200 bg-slate-50 py-20">
          <div className="mx-auto max-w-6xl px-6">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
              Clear subscription tiers
            </h2>
            <p className="mt-3 max-w-2xl text-sm text-slate-600 md:text-base">
              Start free with your StorePilot subdomain. Upgrade when you add team members,
              larger catalogs, or custom domains. Billing is tracked separately from any
              domain or email renewals.
            </p>

            <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
              {PLAN_CATALOG.map((plan) => (
                <div
                  key={plan.code}
                  className="flex flex-col rounded-xl border border-slate-200 bg-white p-6"
                >
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    {plan.name}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {plan.audience}
                  </p>
                  <p className="mt-5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                    {plan.monthlyPriceMinor === 0n
                      ? "Free"
                      : formatMoney({
                          amountMinor: plan.monthlyPriceMinor,
                          currency: plan.currency,
                        })}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {plan.monthlyPriceMinor === 0n ? "No monthly fee" : "per month"}
                  </p>
                  <ul className="mt-6 space-y-2 border-t border-slate-100 pt-5 text-xs text-slate-700 tabular-nums">
                    <li>Up to {plan.limits.maxProducts.toLocaleString()} products</li>
                    <li>
                      {plan.limits.maxStaff}{" "}
                      {plan.limits.maxStaff === 1 ? "staff account" : "staff accounts"}
                    </li>
                    <li>
                      {plan.limits.customDomains === 0
                        ? "StorePilot subdomain only"
                        : `${plan.limits.customDomains} custom ${plan.limits.customDomains === 1 ? "domain" : "domains"}`}
                    </li>
                    <li>{plan.limits.storageMb.toLocaleString()} MB media storage</li>
                  </ul>
                  <Link
                    href="/register"
                    className="mt-6 inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50"
                  >
                    Get started
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-6 text-sm text-slate-500 sm:flex-row sm:items-center">
          <p>StorePilot · Operated by Benny Digital Access</p>
          <div className="flex items-center gap-6">
            <Link href="/login" className="hover:text-slate-900 transition-colors">
              Sign in
            </Link>
            <Link href="/register" className="hover:text-slate-900 transition-colors">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
