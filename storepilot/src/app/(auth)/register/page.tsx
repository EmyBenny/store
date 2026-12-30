"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { registerAction } from "@/modules/auth/actions";

export default function RegisterPage() {
  const [state, formAction, pending] = useActionState(registerAction, null);

  return (
    <div>
      <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
        Create your StorePilot account
      </h1>
      <p className="mt-1.5 text-sm text-slate-600">
        Start with your free merchant workspace and verify your email address.
      </p>

      {state?.message ? (
        <Alert tone={state.ok ? "success" : "error"} className="mt-5">
          {state.message}
        </Alert>
      ) : null}

      <form action={formAction} className="mt-6 space-y-4">
        <div>
          <Label htmlFor="fullName">Full name</Label>
          <Input
            id="fullName"
            name="fullName"
            type="text"
            autoComplete="name"
            required
            className="mt-1.5"
            placeholder="Adaeze Okafor"
          />
          {state?.fieldErrors?.fullName ? (
            <p className="mt-1 text-xs text-red-700">{state.fieldErrors.fullName[0]}</p>
          ) : null}
        </div>

        <div>
          <Label htmlFor="email">Work email address</Label>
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
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={10}
            className="mt-1.5"
          />
          <p className="mt-1 text-xs text-slate-500">
            At least 10 characters with uppercase, lowercase, and a number.
          </p>
          {state?.fieldErrors?.password ? (
            <p className="mt-1 text-xs text-red-700">{state.fieldErrors.password[0]}</p>
          ) : null}
        </div>

        <div>
          <Label htmlFor="confirmPassword">Confirm password</Label>
          <Input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            className="mt-1.5"
          />
          {state?.fieldErrors?.confirmPassword ? (
            <p className="mt-1 text-xs text-red-700">{state.fieldErrors.confirmPassword[0]}</p>
          ) : null}
        </div>

        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "Creating account..." : "Create account"}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-blue-700 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
