import Link from "next/link";

export function MarketingHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-6">
        <Link
          href="/"
          className="font-display text-lg font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          StorePilot
        </Link>

        <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
          <Link href="/#capabilities" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Capabilities
          </Link>
          <Link href="/#domains" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Domains
          </Link>
          <Link href="/#plans" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Pricing
          </Link>
          <Link href="/login" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Sign in
          </Link>
        </nav>

        <div className="flex items-center shrink-0">
          <Link
            href="/register"
            className="inline-flex h-9 items-center justify-center rounded-lg bg-blue-700 px-4 text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            Create store
          </Link>
        </div>
      </div>
    </header>
  );
}
