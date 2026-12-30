"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resetPasswordAction } from "@/modules/auth/actions";

export default function ResetPasswordPage() {
  const [state, formAction, pending] = useActionState(resetPasswordAction, null);

  return (
    <div>
      <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
        Choose a new password
      </h1>
      <p className="mt-1.5 text-sm text-slate-600">
        Use a strong password you do not use on any other website.
      </p>

      {state?.message ? (
        <Alert tone={state.ok ? "success" : "error"} className="mt-5">
          {state.message}
        </Alert>
      ) : null}

      <form action={formAction} className="mt-6 space-y-4">
        <div>
          <Label htmlFor="password">New password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={10}
            className="mt-1.5"
          />
          {state?.fieldErrors?.password ? (
            <p className="mt-1 text-xs text-red-700">{state.fieldErrors.password[0]}</p>
          ) : null}
        </div>

        <div>
          <Label htmlFor="confirmPassword">Confirm new password</Label>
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
          {pending ? "Updating password..." : "Update password"}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        Need a fresh link?{" "}
        <Link href="/forgot-password" className="font-medium text-blue-700 hover:underline">
          Request reset email
        </Link>
      </p>
    </div>
  );
}
