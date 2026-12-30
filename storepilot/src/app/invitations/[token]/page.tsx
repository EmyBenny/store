import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { getAuthenticatedContext } from "@/modules/auth/service";
import { invitationTokenSchema } from "@/modules/team/schemas";
import { getInvitationPreview } from "@/modules/team/service";
import { InvitationResponseClient } from "@/app/invitations/[token]/invitation-response-client";

export const dynamic = "force-dynamic";

export default async function InvitationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const parsed = invitationTokenSchema.safeParse(token);

  if (!parsed.success) {
    return (
      <InvitationFrame>
        <Alert tone="error">This invitation link is invalid or incomplete.</Alert>
      </InvitationFrame>
    );
  }

  const context = await getAuthenticatedContext();
  if (!context) {
    const nextUrl = encodeURIComponent(`/invitations/${parsed.data}`);
    return (
      <InvitationFrame>
        <p className="text-sm leading-relaxed text-slate-600">
          Sign in or create an account using the email address that received this invitation to
          review and accept it.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={`/login?next=${nextUrl}`}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-blue-700 px-5 text-sm font-medium text-white hover:bg-blue-800 transition-colors"
          >
            Sign in to continue
          </Link>
          <Link
            href={`/register?next=${nextUrl}`}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-5 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors"
          >
            Create account
          </Link>
        </div>
      </InvitationFrame>
    );
  }

  const { data: preview, error } = await getInvitationPreview(parsed.data);

  return (
    <InvitationFrame>
      {error ? (
        <Alert tone="error">{error}</Alert>
      ) : !preview || preview.access_state === "not_found" ? (
        <Alert tone="error">This invitation could not be found.</Alert>
      ) : preview.access_state === "email_mismatch" ? (
        <div className="space-y-4">
          <Alert tone="error">
            You are signed in as {context.email}, which does not match the email address on this
            invitation.
          </Alert>
          <p className="text-xs text-slate-500">
            Sign out and sign back in with the invited email address to respond.
          </p>
        </div>
      ) : preview.status !== "pending" ? (
        <Alert tone="info">
          This invitation for {preview.business_name} is currently{" "}
          <span className="font-semibold capitalize">{preview.status}</span> and can no longer be
          accepted.
        </Alert>
      ) : (
        <InvitationResponseClient
          token={parsed.data}
          businessName={preview.business_name ?? "this business"}
          role={preview.role ?? "staff"}
        />
      )}

      <div className="mt-6 border-t border-slate-100 pt-4">
        <Link href="/dashboard" className="text-xs font-medium text-blue-700 hover:underline">
          Go to dashboard
        </Link>
      </div>
    </InvitationFrame>
  );
}

function InvitationFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <Link
          href="/"
          className="font-display text-lg font-semibold tracking-tight text-slate-900"
        >
          StorePilot
        </Link>
        <h1 className="mt-4 font-display text-xl font-semibold tracking-tight text-slate-900">
          Business workspace invitation
        </h1>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}
