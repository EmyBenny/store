import Link from "next/link";
import { ArrowLeft, LogOut, ShieldCheck } from "lucide-react";
import { logoutAction } from "@/modules/auth/actions";
import type { AuthenticatedContext } from "@/types/auth";

interface AdminShellProps {
  context: AuthenticatedContext;
  children: React.ReactNode;
}

export function AdminShell({ context, children }: AdminShellProps) {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-6">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-blue-400" />
            <span className="font-display text-base font-semibold tracking-tight text-white whitespace-nowrap">
              StorePilot Admin
            </span>
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="h-4 w-4" />
              Merchant View
            </Link>
            <form action={logoutAction}>
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-700 px-3 text-sm font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl p-6 md:p-8">
        <p className="mb-6 text-xs text-slate-400">
          Signed in as {context.email}
          <span className="mx-2" aria-hidden="true">·</span>
          Role: {context.platformAdmin?.role}
          <span className="mx-2" aria-hidden="true">·</span>
          Verification: {context.aal === "aal2" ? "Two-factor verified" : "Single-factor"}
        </p>
        {children}
      </main>
    </div>
  );
}
