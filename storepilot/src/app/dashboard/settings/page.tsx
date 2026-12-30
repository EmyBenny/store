import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { BusinessSettingsForm } from "@/app/dashboard/settings/business-settings-form";
import { LogoUploadCard } from "@/app/dashboard/settings/logo-upload-card";
import { getPublicLogoUrl } from "@/config/business";
import { requireAuthenticatedUser } from "@/modules/auth/service";

export default async function BusinessSettingsPage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Business Settings
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const canEdit = tenant.role === "owner" || tenant.role === "admin";
  const logoUrl = getPublicLogoUrl(tenant.logo_path);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Business Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure independent profile details, branding, address, currency, and workspace
          preferences for {tenant.business_name}.
        </p>
      </div>

      <LogoUploadCard
        tenantId={tenant.id}
        businessName={tenant.business_name}
        logoUrl={logoUrl}
        canEdit={canEdit}
      />

      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <BusinessSettingsForm tenant={tenant} canEdit={canEdit} />
      </div>
    </div>
  );
}
