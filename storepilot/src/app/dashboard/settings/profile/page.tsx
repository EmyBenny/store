import { requireAuthenticatedUser } from "@/modules/auth/service";
import { ProfileForm } from "@/app/dashboard/settings/profile/profile-form";

export default async function ProfileSettingsPage() {
  const context = await requireAuthenticatedUser();

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Account profile
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Update the personal profile associated with your StorePilot login.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <ProfileForm
          email={context.email}
          initialFullName={context.profile?.full_name ?? ""}
          initialPhone={context.profile?.phone ?? ""}
          initialLocale={context.profile?.preferred_locale ?? "en-NG"}
        />
      </div>
    </div>
  );
}
