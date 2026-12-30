import { DashboardShellClient } from "@/components/layouts/dashboard-shell-client";
import type { AuthenticatedContext } from "@/types/auth";

interface DashboardShellProps {
  context: AuthenticatedContext;
  children: React.ReactNode;
}

export function DashboardShell({ context, children }: DashboardShellProps) {
  const displayName = context.profile?.full_name || context.email;

  return (
    <DashboardShellClient
      displayName={displayName}
      email={context.email}
      memberships={context.memberships}
      activeTenant={context.activeTenant}
      unreadNotificationsCount={context.unreadNotificationsCount}
      isPlatformAdmin={Boolean(context.platformAdmin?.isActive)}
    >
      {children}
    </DashboardShellClient>
  );
}
