"use client";

import { useActionState, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  BUSINESS_CATEGORIES,
  SUPPORTED_COUNTRIES,
  SUPPORTED_TIMEZONES,
} from "@/config/business";
import { createStoreAction } from "@/modules/tenants/actions";

interface OnboardingFormProps {
  rootDomain: string;
  defaultEmail: string;
}

function suggestSubdomain(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function OnboardingForm({ rootDomain, defaultEmail }: OnboardingFormProps) {
  const [state, formAction, pending] = useActionState(createStoreAction, null);
  const [storeName, setStoreName] = useState("");
  const [subdomain, setSubdomain] = useState("");
  const [editedSubdomain, setEditedSubdomain] = useState(false);

  const cleanRoot = rootDomain.replace(/:\d+$/, "");

  return (
    <form action={formAction} className="space-y-8">
      {state?.message ? (
        <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>
      ) : null}

      <section className="space-y-4">
        <div className="border-b border-slate-200 pb-2">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            1. Business identity
          </h2>
          <p className="text-xs text-slate-500">
            Required details to create your isolated business workspace and free subdomain.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="businessName">Business name</Label>
            <Input
              id="businessName"
              name="businessName"
              required
              className="mt-1.5"
              placeholder="Benny Gadgets Limited"
            />
            {state?.fieldErrors?.businessName ? (
              <p className="mt-1 text-xs text-red-700">{state.fieldErrors.businessName[0]}</p>
            ) : null}
          </div>

          <div>
            <Label htmlFor="storeName">Store name</Label>
            <Input
              id="storeName"
              name="storeName"
              required
              value={storeName}
              onChange={(e) => {
                setStoreName(e.target.value);
                if (!editedSubdomain) {
                  setSubdomain(suggestSubdomain(e.target.value));
                }
              }}
              className="mt-1.5"
              placeholder="Benny Gadgets"
            />
            {state?.fieldErrors?.storeName ? (
              <p className="mt-1 text-xs text-red-700">{state.fieldErrors.storeName[0]}</p>
            ) : null}
          </div>
        </div>

        <div>
          <Label htmlFor="subdomain">Free StorePilot subdomain</Label>
          <div className="mt-1.5 flex rounded-lg border border-slate-300 bg-white focus-within:border-blue-700 focus-within:ring-2 focus-within:ring-blue-700/15">
            <input
              id="subdomain"
              name="subdomain"
              required
              value={subdomain}
              onChange={(e) => {
                setEditedSubdomain(true);
                setSubdomain(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
              }}
              placeholder="bennygadgets"
              className="h-10 min-w-0 flex-1 rounded-l-lg bg-transparent px-3 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            <span className="inline-flex h-10 items-center rounded-r-lg border-l border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-600 whitespace-nowrap">
              .{cleanRoot}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            You can connect an existing custom domain later without changing your business email.
          </p>
          {state?.fieldErrors?.subdomain ? (
            <p className="mt-1 text-xs text-red-700">{state.fieldErrors.subdomain[0]}</p>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="category">Business category</Label>
            <select
              id="category"
              name="category"
              defaultValue=""
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            >
              <option value="">Select a category (optional)</option>
              {BUSINESS_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="timezone">Timezone</Label>
            <select
              id="timezone"
              name="timezone"
              defaultValue="Africa/Lagos"
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            >
              {SUPPORTED_TIMEZONES.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <Label htmlFor="description">Short description</Label>
          <textarea
            id="description"
            name="description"
            rows={2}
            maxLength={500}
            placeholder="Briefly describe what your business sells."
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
          />
          {state?.fieldErrors?.description ? (
            <p className="mt-1 text-xs text-red-700">{state.fieldErrors.description[0]}</p>
          ) : null}
        </div>
      </section>

      <section className="space-y-4">
        <div className="border-b border-slate-200 pb-2">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            2. Contact & region
          </h2>
          <p className="text-xs text-slate-500">
            Logo upload is available in Business Settings immediately after creating your workspace.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="countryCode">Country</Label>
            <select
              id="countryCode"
              name="countryCode"
              defaultValue="NG"
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            >
              {SUPPORTED_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="currency">Primary currency</Label>
            <select
              id="currency"
              name="currency"
              defaultValue="NGN"
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            >
              <option value="NGN">NGN — Nigerian Naira</option>
              <option value="USD">USD — US Dollar</option>
              <option value="GBP">GBP — British Pound</option>
              <option value="EUR">EUR — Euro</option>
              <option value="GHS">GHS — Ghanaian Cedi</option>
              <option value="KES">KES — Kenyan Shilling</option>
              <option value="ZAR">ZAR — South African Rand</option>
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="supportEmail">Business email</Label>
            <Input
              id="supportEmail"
              name="supportEmail"
              type="email"
              defaultValue={defaultEmail}
              className="mt-1.5"
              placeholder="orders@yourbusiness.com"
            />
            {state?.fieldErrors?.supportEmail ? (
              <p className="mt-1 text-xs text-red-700">{state.fieldErrors.supportEmail[0]}</p>
            ) : null}
          </div>

          <div>
            <Label htmlFor="contactPhone">Contact phone</Label>
            <Input
              id="contactPhone"
              name="contactPhone"
              type="tel"
              className="mt-1.5"
              placeholder="+234 800 000 0000"
            />
            {state?.fieldErrors?.contactPhone ? (
              <p className="mt-1 text-xs text-red-700">{state.fieldErrors.contactPhone[0]}</p>
            ) : null}
          </div>
        </div>

        <div>
          <Label htmlFor="addressLine1">Business address</Label>
          <Input
            id="addressLine1"
            name="addressLine1"
            className="mt-1.5"
            placeholder="Street address (optional)"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="city">City</Label>
            <Input id="city" name="city" className="mt-1.5" placeholder="Lagos" />
          </div>
          <div>
            <Label htmlFor="state">State / Region</Label>
            <Input id="state" name="state" className="mt-1.5" placeholder="Lagos" />
          </div>
          <div>
            <Label htmlFor="postalCode">Postal code</Label>
            <Input id="postalCode" name="postalCode" className="mt-1.5" placeholder="100001" />
          </div>
        </div>
      </section>

      <Button type="submit" disabled={pending} className="w-full sm:w-auto sm:min-w-[200px]">
        {pending ? "Creating business..." : "Create business & store"}
      </Button>
    </form>
  );
}
