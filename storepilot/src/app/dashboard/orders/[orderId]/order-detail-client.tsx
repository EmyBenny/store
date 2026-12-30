"use client";

import { useActionState } from "react";
import { Printer } from "lucide-react";
import { formatStorePrice } from "@/components/storefront/storefront-product-grid";
import {
  initiateOrderRefundAction,
  updateOrderFulfilmentAction,
} from "@/modules/commerce/actions";
import type {
  OrderEventRecord,
  OrderItemSnapshot,
  OrderRecord,
  PaymentRecord,
} from "@/types/commerce";

interface OrderDetailClientProps {
  order: OrderRecord;
  items: OrderItemSnapshot[];
  payments: PaymentRecord[];
  refunds: Array<{
    id: string;
    provider_refund_ref: string;
    amount_minor: string;
    currency: string;
    reason: string | null;
    status: string;
    created_at: string;
  }>;
  events: OrderEventRecord[];
  canManage: boolean;
  canRefund: boolean;
}

export function OrderDetailClient({
  order,
  items,
  payments,
  refunds,
  events,
  canManage,
  canRefund,
}: OrderDetailClientProps) {
  const [updateState, updateAction, isUpdating] = useActionState(
    updateOrderFulfilmentAction,
    null,
  );
  const [refundState, refundAction, isRefunding] = useActionState(
    initiateOrderRefundAction,
    null,
  );

  const refundableRemaining =
    BigInt(order.total_minor) - BigInt(order.refunded_minor);
  const canIssueRefund =
    canRefund &&
    refundableRemaining > 0n &&
    (order.payment_status === "paid" || order.payment_status === "partially_refunded");

  const addr = order.shipping_address_json ?? {};
  const formattedAddress = [
    addr.line1,
    addr.line2,
    addr.city,
    addr.state,
    addr.postal_code,
    addr.country_code,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-mono text-2xl font-semibold tracking-tight text-slate-900">
            {order.order_number}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Placed {new Date(order.created_at).toLocaleString()}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <span className="rounded-md bg-[#E3EFE8] px-2.5 py-1 text-xs font-medium capitalize text-[#13382C]">
            Payment: {order.payment_status.replace(/_/g, " ")}
          </span>
          <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium capitalize text-slate-700">
            Fulfilment: {order.fulfilment_status.replace(/_/g, " ")}
          </span>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" /> Print summary
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Immutable line items */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Order items</h2>
            <ul className="mt-4 divide-y divide-slate-100">
              {items.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-4 py-3 text-sm">
                  <div>
                    <p className="font-medium text-slate-900">{item.product_name_snapshot}</p>
                    <p className="text-xs text-slate-500">
                      {item.variant_title_snapshot ? `${item.variant_title_snapshot} · ` : ""}
                      {item.sku_snapshot ? `SKU ${item.sku_snapshot} · ` : ""}
                      {item.product_type} · Qty {item.quantity}
                    </p>
                  </div>
                  <p className="font-semibold text-slate-900 tabular-nums">
                    {formatStorePrice(item.line_total_minor, order.currency)}
                  </p>
                </li>
              ))}
            </ul>

            <div className="mt-4 space-y-1.5 border-t border-slate-200 pt-4 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Subtotal</span>
                <span className="tabular-nums">
                  {formatStorePrice(order.subtotal_minor, order.currency)}
                </span>
              </div>
              {BigInt(order.discount_minor) > 0n ? (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount {order.discount_code ? `(${order.discount_code})` : ""}</span>
                  <span className="tabular-nums">
                    −{formatStorePrice(order.discount_minor, order.currency)}
                  </span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span className="text-slate-500">Shipping ({order.shipping_method_name})</span>
                <span className="tabular-nums">
                  {formatStorePrice(order.shipping_minor, order.currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Tax</span>
                <span className="tabular-nums">
                  {formatStorePrice(order.tax_minor, order.currency)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-semibold text-slate-900">
                <span>Total</span>
                <span className="tabular-nums">
                  {formatStorePrice(order.total_minor, order.currency)}
                </span>
              </div>
              {BigInt(order.refunded_minor) > 0n ? (
                <div className="flex justify-between text-rose-700">
                  <span>Refunded</span>
                  <span className="tabular-nums">
                    −{formatStorePrice(order.refunded_minor, order.currency)}
                  </span>
                </div>
              ) : null}
            </div>
          </section>

          {/* Payment & Refund History */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Payments &amp; refunds</h2>
            {payments.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No payment attempts recorded.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-[#F6F8F6] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-mono font-medium text-slate-900">{p.provider_reference}</p>
                      <p className="text-slate-500">
                        {p.provider} {p.channel ? `· ${p.channel}` : ""} ·{" "}
                        {new Date(p.created_at).toLocaleString()}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold tabular-nums">
                        {formatStorePrice(p.amount_minor, p.currency)}
                      </p>
                      <p className="capitalize text-slate-600">{p.status.replace(/_/g, " ")}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {refunds.length > 0 ? (
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold text-slate-700">Refund records</p>
                {refunds.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded-xl border border-rose-100 bg-rose-50/60 px-3.5 py-2 text-xs"
                  >
                    <span>
                      <span className="font-mono font-medium">{r.provider_refund_ref}</span>
                      {r.reason ? ` — ${r.reason}` : ""}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatStorePrice(r.amount_minor, r.currency)} ({r.status})
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </section>

          {/* Timeline */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Order timeline</h2>
            {events.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No events yet.</p>
            ) : (
              <ol className="mt-3 space-y-3">
                {events.map((ev) => (
                  <li key={ev.id} className="border-l-2 border-[#13382C]/30 pl-3 text-xs">
                    <p className="font-medium text-slate-900">{ev.summary}</p>
                    <p className="text-slate-500">
                      {ev.actor_type.replace(/_/g, " ")} ·{" "}
                      {new Date(ev.created_at).toLocaleString()}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <aside className="space-y-6 lg:col-span-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Customer</h2>
            <p className="mt-2 text-sm font-medium text-slate-900">
              {order.customer_first_name} {order.customer_last_name}
            </p>
            <p className="text-xs text-slate-600">{order.customer_email}</p>
            <p className="text-xs text-slate-600">{order.customer_phone}</p>
            {formattedAddress ? (
              <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
                {formattedAddress}
              </p>
            ) : null}
            {order.delivery_instructions ? (
              <p className="mt-2 text-xs italic text-slate-500">
                Note: {order.delivery_instructions}
              </p>
            ) : null}
          </section>

          {canManage ? (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 print:hidden">
              <h2 className="text-sm font-semibold text-slate-900">Update fulfilment</h2>
              <form action={updateAction} className="mt-3 space-y-3">
                <input type="hidden" name="tenantId" value={order.tenant_id} />
                <input type="hidden" name="orderId" value={order.id} />

                <label className="block">
                  <span className="text-xs font-medium text-slate-600">Fulfilment status</span>
                  <select
                    name="fulfilmentStatus"
                    defaultValue={order.fulfilment_status}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  >
                    <option value="unfulfilled">Unfulfilled</option>
                    <option value="processing">Processing</option>
                    <option value="ready_for_collection">Ready for collection</option>
                    <option value="shipped">Shipped</option>
                    <option value="delivered">Delivered</option>
                    <option value="cancelled">Cancelled</option>
                    <option value="returned">Returned</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-600">Carrier</span>
                  <input
                    type="text"
                    name="trackingCarrier"
                    defaultValue={order.tracking_carrier ?? ""}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-600">Tracking number</span>
                  <input
                    type="text"
                    name="trackingNumber"
                    defaultValue={order.tracking_number ?? ""}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-600">Tracking URL</span>
                  <input
                    type="url"
                    name="trackingUrl"
                    defaultValue={order.tracking_url ?? ""}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-600">Internal merchant notes</span>
                  <textarea
                    name="internalNotes"
                    rows={3}
                    defaultValue={order.internal_notes ?? ""}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </label>

                {updateState ? (
                  <p
                    className={`text-xs ${
                      updateState.ok ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {updateState.message}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={isUpdating}
                  className="w-full rounded-xl bg-[#13382C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1b4b3b] disabled:opacity-60"
                >
                  {isUpdating ? "Saving..." : "Save order update"}
                </button>
              </form>
            </section>
          ) : null}

          {canIssueRefund ? (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 print:hidden">
              <h2 className="text-sm font-semibold text-slate-900">Issue refund</h2>
              <p className="mt-1 text-xs text-slate-500">
                Remaining refundable:{" "}
                <span className="font-semibold tabular-nums">
                  {formatStorePrice(refundableRemaining.toString(), order.currency)}
                </span>
              </p>
              <form action={refundAction} className="mt-3 space-y-3">
                <input type="hidden" name="tenantId" value={order.tenant_id} />
                <input type="hidden" name="orderId" value={order.id} />

                <label className="block">
                  <span className="text-xs font-medium text-slate-600">
                    Amount ({order.currency})
                  </span>
                  <input
                    type="text"
                    name="amountMajor"
                    required
                    placeholder={(Number(refundableRemaining) / 100).toFixed(2)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs tabular-nums"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-600">Reason</span>
                  <input
                    type="text"
                    name="reason"
                    placeholder="Customer request, damaged item..."
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </label>

                {refundState ? (
                  <p
                    className={`text-xs ${
                      refundState.ok ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {refundState.message}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={isRefunding}
                  className="w-full rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-60"
                >
                  {isRefunding ? "Submitting..." : "Submit Paystack refund"}
                </button>
              </form>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
