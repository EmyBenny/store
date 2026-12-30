import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { getTenantOrderDetail } from "@/modules/commerce/service";
import { OrderDetailClient } from "@/app/dashboard/orders/[orderId]/order-detail-client";

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Order Details
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const detail = await getTenantOrderDetail(tenant.id, orderId);
  if (!detail.order) notFound();

  const canManage =
    tenant.role === "owner" || tenant.role === "admin" || tenant.role === "manager";
  const canRefund = tenant.role === "owner" || tenant.role === "admin";

  return (
    <div className="space-y-5">
      <Link
        href="/dashboard/orders"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 print:hidden"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to orders
      </Link>
      <OrderDetailClient
        order={detail.order}
        items={detail.items}
        payments={detail.payments}
        refunds={detail.refunds}
        events={detail.events}
        canManage={canManage}
        canRefund={canRefund}
      />
    </div>
  );
}
