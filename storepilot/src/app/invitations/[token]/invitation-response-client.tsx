"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { acceptInvitationAction, rejectInvitationAction } from "@/modules/team/actions";

interface InvitationResponseClientProps {
  token: string;
  businessName: string;
  role: string;
}

export function InvitationResponseClient({
  token,
  businessName,
  role,
}: InvitationResponseClientProps) {
  const [acceptState, acceptAction, accepting] = useActionState(acceptInvitationAction, null);
  const [rejectState, rejectAction, rejecting] = useActionState(rejectInvitationAction, null);

  const feedback = rejectState ?? acceptState;

  return (
    <div className="space-y-5">
      {feedback?.message ? (
        <Alert tone={feedback.ok ? "success" : "error"}>{feedback.message}</Alert>
      ) : null}

      <p className="text-sm leading-relaxed text-slate-600">
        You have been invited to join{" "}
        <span className="font-semibold text-slate-900">{businessName}</span> as{" "}
        <span className="font-semibold capitalize text-slate-900">{role}</span>.
      </p>

      {!rejectState?.ok ? (
        <div className="flex flex-wrap gap-3">
          <form action={acceptAction}>
            <input type="hidden" name="token" value={token} />
            <Button type="submit" disabled={accepting || rejecting}>
              {accepting ? "Accepting..." : "Accept invitation"}
            </Button>
          </form>

          <form action={rejectAction}>
            <input type="hidden" name="token" value={token} />
            <Button type="submit" variant="secondary" disabled={accepting || rejecting}>
              {rejecting ? "Declining..." : "Decline"}
            </Button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
