import Link from "next/link";
import { getRootDomain } from "@/config/env";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { OnboardingForm } from "@/app/onboarding/onboarding-form";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const context = await requireAuthenticatedUser();

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-6">
          <Link
            href="/dashboard"
            className="font-display text-lg font-semibold tracking-tight text-slate-900"
          >
            StorePilot
          </Link>
          <span className="text-xs text-slate-500">{context.email}</span>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-6 py-10 sm:py-12">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Set up your business and store
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Create an isolated business workspace, claim your free StorePilot subdomain, and
          activate the Free plan. You can manage multiple businesses from one account.
        </p>

        <div className="mt-7 rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
          <OnboardingForm rootDomain={getRootDomain()} defaultEmail={context.email} />
        </div>
      </main>
    </div>
  );
}
