import Link from "next/link";
import { isSupabaseConfigured } from "@/config/env";
import { Alert } from "@/components/ui/alert";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const configured = isSupabaseConfigured();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-6">
          <Link
            href="/"
            className="font-display text-lg font-semibold tracking-tight text-slate-900"
          >
            StorePilot
          </Link>
          <Link
            href="/"
            className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
          >
            Back to home
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-12">
        {!configured ? (
          <Alert tone="info" className="mb-6">
            <strong className="font-semibold">Supabase setup required:</strong>{" "}
            Authentication will stay disabled until{" "}
            <code className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
            <code className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> are
            configured in <code className="font-mono text-xs">.env.local</code> or Vercel.
          </Alert>
        ) : null}
        <div className="rounded-xl border border-slate-200 bg-white p-7 sm:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
