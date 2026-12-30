import Link from "next/link";
import { Store } from "lucide-react";

interface NoBusinessEmptyStateProps {
  title?: string;
  description?: string;
}

export function NoBusinessEmptyState({
  title = "Create your first business workspace",
  description = "Set up a business account to unlock store management, team invitations, and workspace settings.",
}: NoBusinessEmptyStateProps) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-8 sm:p-10">
      <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
        <Store className="h-5 w-5" />
      </span>
      <h2 className="mt-4 font-display text-lg font-semibold text-slate-900">{title}</h2>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">{description}</p>
      <Link
        href="/onboarding"
        className="mt-6 inline-flex h-10 items-center justify-center rounded-lg bg-blue-700 px-5 text-sm font-medium text-white hover:bg-blue-800 transition-colors"
      >
        Set up your store
      </Link>
    </section>
  );
}
