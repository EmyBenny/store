"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateProfileAction } from "@/modules/auth/actions";

interface ProfileFormProps {
  email: string;
  initialFullName: string;
  initialPhone: string;
  initialLocale: string;
}

export function ProfileForm({
  email,
  initialFullName,
  initialPhone,
  initialLocale,
}: ProfileFormProps) {
  const [state, formAction, pending] = useActionState(updateProfileAction, null);

  return (
    <form action={formAction} className="space-y-5">
      {state?.message ? (
        <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>
      ) : null}

      <div>
        <Label htmlFor="email">Email address</Label>
        <Input id="email" type="email" value={email} disabled className="mt-1.5" />
        <p className="mt-1 text-xs text-slate-500">
          Your sign-in email cannot be edited directly here.
        </p>
      </div>

      <div>
        <Label htmlFor="fullName">Full name</Label>
        <Input
          id="fullName"
          name="fullName"
          type="text"
          required
          defaultValue={initialFullName}
          className="mt-1.5"
        />
        {state?.fieldErrors?.fullName ? (
          <p className="mt-1 text-xs text-red-700">{state.fieldErrors.fullName[0]}</p>
        ) : null}
      </div>

      <div>
        <Label htmlFor="phone">Phone number</Label>
        <Input
          id="phone"
          name="phone"
          type="tel"
          defaultValue={initialPhone}
          placeholder="+234 800 000 0000"
          className="mt-1.5"
        />
        {state?.fieldErrors?.phone ? (
          <p className="mt-1 text-xs text-red-700">{state.fieldErrors.phone[0]}</p>
        ) : null}
      </div>

      <div>
        <Label htmlFor="preferredLocale">Preferred locale</Label>
        <select
          id="preferredLocale"
          name="preferredLocale"
          defaultValue={initialLocale}
          className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
        >
          <option value="en-NG">English (Nigeria)</option>
          <option value="en-GB">English (United Kingdom)</option>
          <option value="en-US">English (United States)</option>
        </select>
      </div>

      <Button type="submit" disabled={pending}>
        {pending ? "Saving..." : "Save changes"}
      </Button>
    </form>
  );
}
