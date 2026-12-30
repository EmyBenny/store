"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SUPPORTED_TIMEZONES } from "@/config/business";
import { updateStoreSettingsAction } from "@/modules/tenants/actions";
import type { TenantSummary } from "@/types/database";

interface StoreSettingsFormProps {
  tenant: TenantSummary;
  canEdit: boolean;
}

export function StoreSettingsForm({ tenant, canEdit }: StoreSettingsFormProps) {
  const [state, formAction, pending] = useActionState(updateStoreSettingsAction, null);

  if (!tenant.store_id) {
    return (
      <Alert tone="info">
        No store record is attached to this workspace yet. Contact support if this persists.
      </Alert>
    );
  }

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="tenantId" value={tenant.id} />
      <input type="hidden" name="storeId" value={tenant.store_id} />

      {state?.message ? (
        <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>
      ) : null}

      {!canEdit ? (
        <Alert tone="info">
          You have read-only access to store settings. Ask a business owner or admin to make
          changes.
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="storeName">Store name</Label>
          <Input
            id="storeName"
            name="storeName"
            defaultValue={tenant.store_name ?? tenant.business_name}
            disabled={!canEdit}
            required
            className="mt-1.5"
          />
          {state?.fieldErrors?.storeName ? (
            <p className="mt-1 text-xs text-red-700">{state.fieldErrors.storeName[0]}</p>
          ) : null}
        </div>

        <div>
          <Label htmlFor="timezone">Store timezone</Label>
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

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="contactEmail">Storefront contact email</Label>
          <Input
            id="contactEmail"
            name="contactEmail"
            type="email"
            defaultValue={tenant.store_contact_email ?? tenant.support_email ?? ""}
            disabled={!canEdit}
            className="mt-1.5"
            placeholder="store@yourbusiness.com"
          />
          {state?.fieldErrors?.contactEmail ? (
            <p className="mt-1 text-xs text-red-700">{state.fieldErrors.contactEmail[0]}</p>
          ) : null}
        </div>

        <div>
          <Label htmlFor="contactPhone">Storefront contact phone</Label>
          <Input
            id="contactPhone"
            name="contactPhone"
            type="tel"
            defaultValue={tenant.store_contact_phone ?? tenant.contact_phone ?? ""}
            disabled={!canEdit}
            className="mt-1.5"
            placeholder="+234 800 000 0000"
          />
        </div>
      </div>

      <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
        <input
          type="checkbox"
          name="isLive"
          defaultChecked={tenant.store_is_live}
          disabled={!canEdit}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
        />
        <span>
          <span className="block text-sm font-medium text-slate-900">
            Storefront availability: Live
          </span>
          <span className="block text-xs text-slate-600">
            When turned off, visitors see a paused notice instead of your storefront.
          </span>
        </span>
      </label>

      {canEdit ? (
        <Button type="submit" disabled={pending}>
          {pending ? "Saving..." : "Save store settings"}
        </Button>
      ) : null}
    </form>
  );
}
