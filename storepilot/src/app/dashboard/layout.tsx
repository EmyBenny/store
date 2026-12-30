import { DashboardShell } from "@/components/layouts/dashboard-shell";
import { requireAuthenticatedUser } from "@/modules/auth/service";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const context = await requireAuthenticatedUser();
  return <DashboardShell context={context}>{children}</DashboardShell>;
}
