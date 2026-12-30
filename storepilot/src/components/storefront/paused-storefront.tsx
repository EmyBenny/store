import * as React from "react";

export function PausedStorefrontNotice() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-center">
      <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
        This store is temporarily unavailable
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600">
        Please check back later or contact the business directly. If you are the store
        owner, sign in to your StorePilot dashboard to review your account status.
      </p>
    </main>
  );
}
