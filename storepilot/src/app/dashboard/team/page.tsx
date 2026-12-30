import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { TeamManagementClient } from "@/app/dashboard/team/team-management-client";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { listTenantInvitations, listTenantTeamMembers } from "@/modules/team/service";

export default async function TeamPage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Team & Staff
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const canViewInvitations = tenant.role === "owner" || tenant.role === "admin";
  const [membersRes, invitationsRes] = await Promise.all([
    listTenantTeamMembers(tenant.id),
    canViewInvitations
      ? listTenantInvitations(tenant.id)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const appOrigin = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Team & Staff
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage member access, roles, permission overrides, and invitations for{" "}
          {tenant.business_name}.
        </p>
      </div>

      <TeamManagementClient
        tenantId={tenant.id}
        currentUserId={context.userId}
        actorRole={tenant.role}
        members={membersRes.data}
        invitations={invitationsRes.data}
        appOrigin={appOrigin}
        membersError={membersRes.error}
        invitationsError={invitationsRes.error}
      />
    </div>
  );
}
