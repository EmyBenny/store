"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  KeyRound,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  inviteMemberAction,
  removeMemberAction,
  revokeInvitationAction,
  setPermissionOverrideAction,
  updateMemberRoleAction,
  updateMemberStatusAction,
  type InviteCreatedData,
} from "@/modules/team/actions";
import { OVERRIDABLE_PERMISSIONS, type ActionResult } from "@/types/auth";
import type { TeamMember, TenantInvitation, TenantRole } from "@/types/database";

interface TeamManagementClientProps {
  tenantId: string;
  currentUserId: string;
  actorRole: TenantRole;
  members: TeamMember[];
  invitations: TenantInvitation[];
  appOrigin: string;
  membersError: string | null;
  invitationsError: string | null;
}

const INITIAL_INVITE_STATE: ActionResult<InviteCreatedData> | null = null;

export function TeamManagementClient({
  tenantId,
  currentUserId,
  actorRole,
  members,
  invitations,
  appOrigin,
  membersError,
  invitationsError,
}: TeamManagementClientProps) {
  const router = useRouter();
  const canManageTeam = actorRole === "owner" || actorRole === "admin";
  const assignableRoles: Array<Exclude<TenantRole, "owner">> =
    actorRole === "owner" ? ["admin", "manager", "staff"] : ["manager", "staff"];

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteState, inviteAction, isInviting] = useActionState(
    inviteMemberAction,
    INITIAL_INVITE_STATE,
  );
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [isPending, startTransition] = useTransition();
  const [permissionsMember, setPermissionsMember] = useState<TeamMember | null>(null);
  const [removeTarget, setRemoveTarget] = useState<TeamMember | null>(null);

  function canModifyMember(target: TeamMember): boolean {
    if (!canManageTeam) return false;
    if (target.user_id === currentUserId) return false;
    if (target.role === "owner") return false;
    if (actorRole === "admin" && target.role === "admin") return false;
    return true;
  }

  function runAction(fn: () => Promise<ActionResult>) {
    setFeedback(null);
    startTransition(async () => {
      const result = await fn();
      setFeedback(result);
      if (result.ok) {
        setRemoveTarget(null);
        router.refresh();
      }
    });
  }

  async function copyInviteLink(path: string) {
    const fullUrl = `${window.location.origin || appOrigin}${path}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  const latestInviteUrl = inviteState?.data?.invitePath
    ? `${typeof window !== "undefined" ? window.location.origin : appOrigin}${inviteState.data.invitePath}`
    : null;

  return (
    <div className="space-y-6">
      {feedback?.message ? (
        <Alert tone={feedback.ok ? "success" : "error"}>{feedback.message}</Alert>
      ) : null}

      {inviteState?.ok && inviteState.data && latestInviteUrl ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-emerald-900">
                Invitation created for {inviteState.data.email} ({inviteState.data.role})
              </p>
              <p className="mt-1 text-xs text-emerald-800">
                {inviteState.message} This link is shown only once.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => copyInviteLink(inviteState.data!.invitePath)}
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied" : "Copy link"}
            </Button>
          </div>
          <div className="mt-3 overflow-x-auto rounded-lg border border-emerald-200 bg-white px-3 py-2 font-mono text-xs text-slate-800">
            {latestInviteUrl}
          </div>
        </div>
      ) : null}

      {/* Header row with Invite trigger */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Workspace members ({members.length})
          </h2>
          <p className="text-xs text-slate-500">
            Your role in this business: <span className="font-medium capitalize">{actorRole}</span>
          </p>
        </div>

        {canManageTeam ? (
          <Button type="button" onClick={() => setInviteOpen((prev) => !prev)}>
            <UserPlus className="h-4 w-4" />
            {inviteOpen ? "Close invite form" : "Invite member"}
          </Button>
        ) : null}
      </div>

      {/* Invite Form Panel */}
      {inviteOpen && canManageTeam ? (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Invite a team member
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Generates a secure, single-use invitation link bound to the invitee&apos;s verified
            email address.
          </p>

          {inviteState && !inviteState.ok && inviteState.message ? (
            <div className="mt-4">
              <Alert tone="error">{inviteState.message}</Alert>
            </div>
          ) : null}

          <form action={inviteAction} className="mt-4 grid gap-4 sm:grid-cols-4">
            <input type="hidden" name="tenantId" value={tenantId} />

            <div className="sm:col-span-2">
              <Label htmlFor="invite-email">Email address</Label>
              <Input
                id="invite-email"
                name="email"
                type="email"
                required
                placeholder="teammate@company.com"
                className="mt-1.5"
              />
              {inviteState?.fieldErrors?.email ? (
                <p className="mt-1 text-xs text-red-700">{inviteState.fieldErrors.email[0]}</p>
              ) : null}
            </div>

            <div>
              <Label htmlFor="invite-role">Role</Label>
              <select
                id="invite-role"
                name="role"
                defaultValue="staff"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              >
                {assignableRoles.map((r) => (
                  <option key={r} value={r}>
                    {r.charAt(0).toUpperCase() + r.slice(1)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="invite-days">Expires (days)</Label>
              <Input
                id="invite-days"
                name="expiresInDays"
                type="number"
                min={1}
                max={30}
                defaultValue={7}
                className="mt-1.5 tabular-nums"
              />
            </div>

            <div className="flex items-center gap-2 sm:col-span-4">
              <Button type="submit" disabled={isInviting}>
                {isInviting ? "Creating link..." : "Create invitation link"}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setInviteOpen(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </section>
      ) : null}

      {/* Members Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {membersError ? (
          <div className="p-6">
            <Alert tone="error">{membersError}</Alert>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-5 py-3">Member</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Overrides</th>
                  {canManageTeam ? <th className="px-5 py-3 text-right">Actions</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {members.map((member) => {
                  const editable = canModifyMember(member);
                  const overrideCount = Object.keys(member.permission_overrides ?? {}).length;

                  return (
                    <tr key={member.membership_id} className="hover:bg-slate-50/50">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">
                          {member.full_name || "Unnamed member"}
                          {member.user_id === currentUserId ? (
                            <span className="ml-2 text-xs font-normal text-slate-500">(You)</span>
                          ) : null}
                        </p>
                        <p className="text-xs text-slate-500">
                          {member.email ?? "Hidden for your role"}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        {editable ? (
                          <select
                            aria-label={`Change role for ${member.email ?? member.full_name ?? "member"}`}
                            disabled={isPending}
                            defaultValue={member.role}
                            onChange={(e) => {
                              const fd = new FormData();
                              fd.set("membershipId", member.membership_id);
                              fd.set("role", e.target.value);
                              runAction(() => updateMemberRoleAction(fd));
                            }}
                            className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs font-medium text-slate-800 focus:border-blue-700 focus:outline-none"
                          >
                            {assignableRoles.map((r) => (
                              <option key={r} value={r}>
                                {r.charAt(0).toUpperCase() + r.slice(1)}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="capitalize text-slate-700">{member.role}</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`text-xs font-medium capitalize ${
                            member.status === "active" ? "text-emerald-700" : "text-amber-700"
                          }`}
                        >
                          {member.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500 tabular-nums">
                        {overrideCount > 0 ? `${overrideCount} custom` : "Role default"}
                      </td>
                      {canManageTeam ? (
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-2">
                            {editable ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setPermissionsMember(member)}
                                  className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  <KeyRound className="h-3 w-3" />
                                  Permissions
                                </button>
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => {
                                    const fd = new FormData();
                                    fd.set("membershipId", member.membership_id);
                                    fd.set(
                                      "status",
                                      member.status === "active" ? "suspended" : "active",
                                    );
                                    runAction(() => updateMemberStatusAction(fd));
                                  }}
                                  className="inline-flex h-8 items-center rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  {member.status === "active" ? "Suspend" : "Reactivate"}
                                </button>
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => setRemoveTarget(member)}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-red-200 text-red-700 hover:bg-red-50"
                                  aria-label={`Remove ${member.email ?? "member"}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            ) : (
                              <span className="text-xs text-slate-400">Protected</span>
                            )}
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Invitations History */}
      {canManageTeam ? (
        <section className="space-y-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">Invitations</h2>
            <p className="text-xs text-slate-500">
              Only SHA-256 token hashes are stored in PostgreSQL; plaintext links are never saved.
            </p>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            {invitationsError ? (
              <div className="p-6">
                <Alert tone="error">{invitationsError}</Alert>
              </div>
            ) : invitations.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">No invitations created yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <tr>
                      <th className="px-5 py-3">Invited email</th>
                      <th className="px-5 py-3">Role</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Expires</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {invitations.map((inv) => {
                      const canRevoke =
                        inv.status === "pending" &&
                        (actorRole === "owner" || inv.role !== "admin");
                      return (
                        <tr key={inv.id}>
                          <td className="px-5 py-3 text-slate-900">{inv.email}</td>
                          <td className="px-5 py-3 capitalize text-slate-700">{inv.role}</td>
                          <td className="px-5 py-3 capitalize text-xs font-medium text-slate-700">
                            {inv.status}
                          </td>
                          <td className="px-5 py-3 text-xs text-slate-500 tabular-nums">
                            {new Date(inv.expires_at).toLocaleDateString("en-NG", {
                              dateStyle: "medium",
                            })}
                          </td>
                          <td className="px-5 py-3 text-right">
                            {canRevoke ? (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => {
                                  const fd = new FormData();
                                  fd.set("invitationId", inv.id);
                                  runAction(() => revokeInvitationAction(fd));
                                }}
                                className="text-xs font-medium text-red-700 hover:underline"
                              >
                                Revoke
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      ) : null}

      {/* Permission Overrides Modal */}
      {permissionsMember ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Permission overrides
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {permissionsMember.full_name || permissionsMember.email} ·{" "}
                  <span className="capitalize">{permissionsMember.role}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPermissionsMember(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close permission overrides"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 divide-y divide-slate-100">
              {OVERRIDABLE_PERMISSIONS.map((perm) => {
                const current = permissionsMember.permission_overrides?.[perm.key];
                const mode =
                  current === true ? "grant" : current === false ? "deny" : "default";
                return (
                  <div
                    key={perm.key}
                    className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">{perm.label}</p>
                      <p className="text-xs text-slate-500">{perm.description}</p>
                    </div>
                    <select
                      defaultValue={mode}
                      disabled={isPending}
                      onChange={(e) => {
                        const fd = new FormData();
                        fd.set("tenantId", tenantId);
                        fd.set("membershipId", permissionsMember.membership_id);
                        fd.set("permissionKey", perm.key);
                        fd.set("mode", e.target.value);
                        runAction(async () => {
                          const res = await setPermissionOverrideAction(fd);
                          if (res.ok) {
                            const updated = { ...(permissionsMember.permission_overrides ?? {}) };
                            if (e.target.value === "default") delete updated[perm.key];
                            else updated[perm.key] = e.target.value === "grant";
                            setPermissionsMember({
                              ...permissionsMember,
                              permission_overrides: updated,
                            });
                          }
                          return res;
                        });
                      }}
                      className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:border-blue-700 focus:outline-none"
                    >
                      <option value="default">Role default</option>
                      <option value="grant">Grant</option>
                      <option value="deny">Deny</option>
                    </select>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 flex justify-end">
              <Button type="button" variant="secondary" onClick={() => setPermissionsMember(null)}>
                Done
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Remove Member Confirmation Modal */}
      {removeTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-700">
                <UserMinus className="h-4 w-4" />
              </span>
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Remove team member?
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  Remove{" "}
                  <span className="font-medium text-slate-900">
                    {removeTarget.email ?? removeTarget.full_name ?? "this member"}
                  </span>{" "}
                  from this business workspace immediately. They can only rejoin with a new
                  invitation.
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setRemoveTarget(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={isPending}
                onClick={() => {
                  const fd = new FormData();
                  fd.set("membershipId", removeTarget.membership_id);
                  runAction(() => removeMemberAction(fd));
                }}
              >
                {isPending ? "Removing..." : "Remove member"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
