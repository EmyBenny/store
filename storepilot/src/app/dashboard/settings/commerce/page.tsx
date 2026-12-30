import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { getTenantCommerceSettings } from "@/modules/commerce/service";
import { CommerceSettingsClient } from "@/app/dashboard/settings/commerce/commerce-settings-client";

export default async function CommerceSettingsPage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Commerce &amp; Paystack
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const settings = await getTenantCommerceSettings(tenant.id);
  const canEditBilling = tenant.role === "owner" || tenant.role === "admin";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Commerce &amp; Paystack
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure Paystack checkout, tax rules, shipping methods, and promo codes for{" "}
          {tenant.business_name}.
        </p>
      </div>

      <CommerceSettingsClient
        tenantId={tenant.id}
        currency={tenant.base_currency}
        canEditBilling={canEditBilling}
        shippingMethods={settings.shippingMethods}
        taxSettings={settings.taxSettings}
        discountCodes={settings.discountCodes}
        paymentSettings={settings.paymentSettings}
      />
    </div>
  );
}
