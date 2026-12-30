import { redirect } from "next/navigation";
import { MfaClientForm } from "@/app/admin/mfa/mfa-client-form";
import { requireAuthenticatedUser } from "@/modules/auth/service";

export const dynamic = "force-dynamic";

export default async function AdminMfaPage() {
  const context = await requireAuthenticatedUser();

  if (!context.platformAdmin || !context.platformAdmin.isActive) {
    redirect("/dashboard");
  }

  if (context.aal === "aal2") {
    redirect("/admin");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-6 py-12 text-slate-100">
      <div className="w-full max-w-md rounded-xl border border-slate-800 bg-slate-900 p-7">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
          Two-factor verification required
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Platform administrator access requires an authenticator app verification code.
        </p>
        <div className="mt-6">
          <MfaClientForm />
        </div>
      </div>
    </div>
  );
}
