"use client";

import Link from "next/link";
import { Suspense, useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginAction } from "@/modules/auth/actions";

function LoginForm() {
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next") ?? "/dashboard";
  const callbackError = searchParams.get("error");
  const [state, formAction, pending] = useActionState(loginAction, null);

  return (
    <div>
      <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
        Sign in to StorePilot
      </h1>
      <p className="mt-1.5 text-sm text-slate-600">
        Access your merchant dashboard and online stores.
      </p>

      {callbackError === "invalid_callback" ? (
        <Alert tone="error" className="mt-5">
          That verification link is invalid or has expired. Please request a new one.
        </Alert>
      ) : null}

      {state?.message ? (
        <Alert tone={state.ok ? "success" : "error"} className="mt-5">
          {state.message}
        </Alert>
      ) : null}

      <form action={formAction} className="mt-6 space-y-4">
        <input type="hidden" name="next" value={nextParam} />

        <div>
          <Label htmlFor="email">Email address</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            className="mt-1.5"
            placeholder="you@yourbusiness.com"
          />
          {state?.fieldErrors?.email ? (
            <p className="mt-1 text-xs text-red-700">{state.fieldErrors.email[0]}</p>
          ) : null}
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="password">Password</Label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="mt-1.5"
          />
          {state?.fieldErrors?.password ? (
            <p className="mt-1 text-xs text-red-700">{state.fieldErrors.password[0]}</p>
          ) : null}
        </div>

        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "Signing in..." : "Sign in"}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        New to StorePilot?{" "}
        <Link href="/register" className="font-medium text-blue-700 hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="text-sm text-slate-500">Loading sign-in form...</div>}>
      <LoginForm />
    </Suspense>
  );
}
