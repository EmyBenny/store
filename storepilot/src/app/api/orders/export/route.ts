import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/config/env";
import { readActiveTenantCookie, resolveActiveTenant } from "@/lib/security/active-tenant";
import { getAuthenticatedContext } from "@/modules/auth/service";
import { escapeCsvCell, getTenantOrders } from "@/modules/commerce/service";

export async function GET(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }

  const context = await getAuthenticatedContext();
  if (!context) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const requested = await readActiveTenantCookie();
  const activeTenant = resolveActiveTenant(context.memberships, requested);
  if (!activeTenant) {
    return NextResponse.json({ error: "No active business workspace." }, { status: 403 });
  }

  const sp = req.nextUrl.searchParams;
  const { data: orders, error } = await getTenantOrders(activeTenant.id, {
    search: sp.get("q") ?? undefined,
    paymentStatus: sp.get("payment") ?? undefined,
    fulfilmentStatus: sp.get("fulfilment") ?? undefined,
  });

  if (error) {
    return NextResponse.json({ error }, { status: 500 });
  }

  const header = [
    "Order Number",
    "Date",
    "Customer Name",
    "Customer Email",
    "Phone",
    "Payment Status",
    "Fulfilment Status",
    "Currency",
    "Subtotal (minor)",
    "Discount (minor)",
    "Shipping (minor)",
    "Tax (minor)",
    "Total (minor)",
    "Refunded (minor)",
    "Shipping Method",
    "Tracking Number",
  ]
    .map(escapeCsvCell)
    .join(",");

  const rows = orders.map((o) =>
    [
      o.order_number,
      o.created_at,
      `${o.customer_first_name} ${o.customer_last_name}`.trim(),
      o.customer_email,
      o.customer_phone,
      o.payment_status,
      o.fulfilment_status,
      o.currency,
      o.subtotal_minor,
      o.discount_minor,
      o.shipping_minor,
      o.tax_minor,
      o.total_minor,
      o.refunded_minor,
      o.shipping_method_name,
      o.tracking_number ?? "",
    ]
      .map(escapeCsvCell)
      .join(","),
  );

  const csv = [header, ...rows].join("\n");
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="storepilot-orders-${activeTenant.slug}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
