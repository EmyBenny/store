"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  BUSINESS_CATEGORIES,
  SUPPORTED_COUNTRIES,
  SUPPORTED_TIMEZONES,
} from "@/config/business";
import { SUPPORTED_CURRENCIES } from "@/lib/money";
import { updateBusinessSettingsAction } from "@/modules/tenants/actions";
import type { TenantSummary } from "@/types/database";

interface BusinessSettingsFormProps {
  tenant: TenantSummary;
  canEdit: boolean;
}

export function BusinessSettingsForm({ tenant, canEdit }: BusinessSettingsFormProps) {
  const [state, formAction, pending] = useActionState(updateBusinessSettingsAction, null);

  return (
    <form action={formAction} className="space-y-8">
      <input type="hidden" name="tenantId" value={tenant.id} />

      {state?.message ? (
        <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>
      ) : null}

      {!canEdit ? (
        <Alert tone="info">
          You have read-only access to business settings. Ask a business owner or admin to make
          changes.
        </Alert>
      ) : null}

      {/* Business profile */}
      <section className="space-y-4">
        <div className="border-b border-slate-200 pb-2">
          <h2 className="font-display text-sm font-semibold text-slate-900">Business profile</h2>
          <p className="text-xs text-slate-500">
            These settings apply only to <span className="font-medium">{tenant.business_name}</span>.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="businessName">Business name</Label>
            <Input
              id="businessName"
              name="businessName"
              defaultValue={tenant.business_name}
              disabled={!canEdit}
              required
              className="mt-1.5"
            />
            {state?.fieldErrors?.businessName ? (
              <p className="mt-1 text-xs text-red-700">{state.fieldErrors.businessName[0]}</p>
            ) : null}
          </div>

          <div>
            <Label htmlFor="category">Business category</Label>
            <select
              id="category"
              name="category"
              defaultValue={tenant.category ?? ""}
              disabled={!canEdit}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 disabled:bg-slate-100 disabled:text-slate-500"
            >
              <option value="">Uncategorized</option>
              {BUSINESS_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <Label htmlFor="description">Description</Label>
          <textarea
            id="description"
            name="description"
            rows={3}
            maxLength={500}
            defaultValue={tenant.description ?? ""}
            disabled={!canEdit}
            placeholder="Describe your business and what you offer."
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 disabled:bg-slate-100 disabled:text-slate-500"
          />
          {state?.fieldErrors?.description ? (
            <p className="mt-1 text-xs text-red-700">{state.fieldErrors.description[0]}</p>
          ) : null}
        </div>
      </section>

      {/* Contact info */}
      <section className="space-y-4">
        <div className="border-b border-slate-200 pb-2">
          <h2 className="font-display text-sm font-semibold text-slate-900">Contact details</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="supportEmail">Support email</Label>
            <Input
              id="supportEmail"
              name="supportEmail"
              type="email"
              defaultValue={tenant.support_email ?? ""}
              disabled={!canEdit}
              className="mt-1.5"
              placeholder="support@yourbusiness.com"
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
              defaultValue={tenant.contact_phone ?? ""}
              disabled={!canEdit}
              className="mt-1.5"
              placeholder="+234 800 000 0000"
            />
          </div>
        </div>
      </section>

      {/* Address */}
      <section className="space-y-4">
        <div className="border-b border-slate-200 pb-2">
          <h2 className="font-display text-sm font-semibold text-slate-900">Business address</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="addressLine1">Address line 1</Label>
            <Input
              id="addressLine1"
              name="addressLine1"
              defaultValue={tenant.address_json?.line1 ?? ""}
              disabled={!canEdit}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="addressLine2">Address line 2</Label>
            <Input
              id="addressLine2"
              name="addressLine2"
              defaultValue={tenant.address_json?.line2 ?? ""}
              disabled={!canEdit}
              className="mt-1.5"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="city">City</Label>
            <Input
              id="city"
              name="city"
              defaultValue={tenant.address_json?.city ?? ""}
              disabled={!canEdit}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="state">State / Province</Label>
            <Input
              id="state"
              name="state"
              defaultValue={tenant.address_json?.state ?? ""}
              disabled={!canEdit}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="postalCode">Postal code</Label>
            <Input
              id="postalCode"
              name="postalCode"
              defaultValue={tenant.address_json?.postal_code ?? ""}
              disabled={!canEdit}
              className="mt-1.5"
            />
          </div>
        </div>
      </section>

      {/* Region & Currency */}
      <section className="space-y-4">
        <div className="border-b border-slate-200 pb-2">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Region, currency & timezone
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="countryCode">Country</Label>
            <select
              id="countryCode"
              name="countryCode"
              defaultValue={tenant.country_code}
              disabled={!canEdit}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 disabled:bg-slate-100 disabled:text-slate-500"
            >
              {SUPPORTED_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="currency">Base currency</Label>
            <select
              id="currency"
              name="currency"
              defaultValue={tenant.base_currency}
              disabled={!canEdit}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 disabled:bg-slate-100 disabled:text-slate-500"
            >
              {SUPPORTED_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="timezone">Timezone</Label>
            <select
              id="timezone"
              name="timezone"
              defaultValue={tenant.timezone}
              disabled={!canEdit}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 disabled:bg-slate-100 disabled:text-slate-500"
            >
              {SUPPORTED_TIMEZONES.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Store Preferences */}
      <section className="space-y-4">
        <div className="border-b border-slate-200 pb-2">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Workspace preferences
          </h2>
          <p className="text-xs text-slate-500">
            Stored now so future catalog and order phases respect your defaults.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="orderPrefix">Order reference prefix</Label>
            <Input
              id="orderPrefix"
              name="orderPrefix"
              defaultValue={tenant.preferences_json?.order_prefix ?? "SP"}
              disabled={!canEdit}
              className="mt-1.5 font-mono uppercase"
              maxLength={10}
            />
            {state?.fieldErrors?.orderPrefix ? (
              <p className="mt-1 text-xs text-red-700">{state.fieldErrors.orderPrefix[0]}</p>
            ) : null}
          </div>

          <div>
            <Label htmlFor="lowStockThreshold">Low-stock alert threshold</Label>
            <Input
              id="lowStockThreshold"
              name="lowStockThreshold"
              type="number"
              min={0}
              max={10000}
              defaultValue={tenant.preferences_json?.low_stock_threshold ?? 5}
              disabled={!canEdit}
              className="mt-1.5 tabular-nums"
            />
            {state?.fieldErrors?.lowStockThreshold ? (
              <p className="mt-1 text-xs text-red-700">
                {state.fieldErrors.lowStockThreshold[0]}
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
            <input
              type="checkbox"
              name="taxInclusivePricing"
              defaultChecked={Boolean(tenant.preferences_json?.tax_inclusive_pricing)}
              disabled={!canEdit}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
            />
            <span className="text-xs text-slate-700">
              <span className="block font-medium text-slate-900">Tax-inclusive pricing</span>
              Prices entered include applicable VAT/sales tax by default.
            </span>
          </label>

          <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
            <input
              type="checkbox"
              name="customerNotesEnabled"
              defaultChecked={tenant.preferences_json?.customer_notes_enabled !== false}
              disabled={!canEdit}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
            />
            <span className="text-xs text-slate-700">
              <span className="block font-medium text-slate-900">Allow customer order notes</span>
              Let shoppers leave delivery instructions once checkout launches.
            </span>
          </label>
        </div>
      </section>

      {canEdit ? (
        <Button type="submit" disabled={pending}>
          {pending ? "Saving settings..." : "Save business settings"}
        </Button>
      ) : null}
    </form>
  );
}
