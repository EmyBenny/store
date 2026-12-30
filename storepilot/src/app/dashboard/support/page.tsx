import Link from "next/link";
import { BookOpen, Mail, ShieldCheck } from "lucide-react";

export default function SupportPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Help & Support
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Guidance for managing your StorePilot business workspaces, team roles, and security.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <BookOpen className="h-5 w-5 text-blue-700" />
          <h2 className="mt-3 font-display text-sm font-semibold text-slate-900">
            Workspace setup
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Create multiple independent businesses from one account using the business switcher in
            the sidebar.
          </p>
          <Link
            href="/onboarding"
            className="mt-4 inline-flex text-xs font-medium text-blue-700 hover:underline"
          >
            Create a business
          </Link>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <ShieldCheck className="h-5 w-5 text-blue-700" />
          <h2 className="mt-3 font-display text-sm font-semibold text-slate-900">
            Team access & invitations
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Owners can invite admins, managers, and staff. Invitation links are single-use and
            require a matching verified email address.
          </p>
          <Link
            href="/dashboard/team"
            className="mt-4 inline-flex text-xs font-medium text-blue-700 hover:underline"
          >
            Open Team & Staff
          </Link>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <Mail className="h-5 w-5 text-blue-700" />
          <h2 className="mt-3 font-display text-sm font-semibold text-slate-900">
            Benny Digital Access support
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            For account or security assistance, reach the StorePilot support team by email.
          </p>
          <a
            href="mailto:support@storepilot.com"
            className="mt-4 inline-flex text-xs font-medium text-blue-700 hover:underline"
          >
            support@storepilot.com
          </a>
        </section>
      </div>
    </div>
  );
}
