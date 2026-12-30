"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { formatStorePrice } from "@/components/storefront/storefront-product-grid";

export interface LookedUpOrder {
  order_number: string;
  currency: string;
  subtotal_minor: string;
  discount_minor: string;
  shipping_minor: string;
  tax_minor: string;
  total_minor: string;
  payment_status: string;
  fulfilment_status: string;
  shipping_method_name: string;
  tracking_carrier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  customer_first_name: string;
  created_at: string;
  items: Array<{
    product_name: string;
    variant_title: string | null;
    product_type: string;
    unit_price_minor: string;
    quantity: number;
    line_total_minor: string;
  }>;
  entitlements?: Array<{
    id: string;
    file_name: string;
    download_count: number;
    download_limit: number | null;
    expires_at: string | null;
  }>;
}

interface OrdersLookupClientProps {
  tenantKey: string;
  basePath: string;
  primaryColor: string;
  initialOrderNumber: string;
  initialToken: string;
  initialOrder: LookedUpOrder | null;
  initialError: string | null;
  authenticatedOrders: LookedUpOrder[];
}

function formatStatus(s: string) {
  return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function OrdersLookupClient({
  tenantKey,
  basePath,
  primaryColor,
  initialOrderNumber,
  initialToken,
  initialOrder,
  initialError,
  authenticatedOrders,
}: OrdersLookupClientProps) {
  const [orderNumber, setOrderNumber] = useState(initialOrderNumber);
  const [token, setToken] = useState(initialToken);
  const [dlError, setDlError] = useState<string | null>(null);

  async function handleDownload(orderNum: string, lookupTok: string, entitlementId: string) {
    setDlError(null);
    try {
      const res = await fetch(`/api/storefront/${encodeURIComponent(tenantKey)}/digital-link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: orderNum,
          lookupToken: lookupTok || undefined,
          entitlementId,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        downloadUrl?: string;
        error?: string;
      } | null;
      if (!res.ok || !json?.downloadUrl) {
        setDlError(json?.error || "Could not prepare download link.");
        return;
      }
      window.location.href = json.downloadUrl;
    } catch {
      setDlError("Network error while preparing download.");
    }
  }

  function renderOrderCard(order: LookedUpOrder, lookupTok: string) {
    return (
      <div
        key={order.order_number}
        className="rounded-2xl border border-black/10 bg-white p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-black/10 pb-4">
          <div>
            <p className="font-mono text-sm font-semibold">{order.order_number}</p>
            <p className="mt-0.5 text-xs opacity-60">
              Placed {new Date(order.created_at).toLocaleDateString()}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-md bg-[#E3EFE8] px-2.5 py-1 font-medium text-[#13382C]">
              Payment: {formatStatus(order.payment_status)}
            </span>
            <span className="rounded-md bg-slate-100 px-2.5 py-1 font-medium text-slate-800">
              Fulfilment: {formatStatus(order.fulfilment_status)}
            </span>
          </div>
        </div>

        <ul className="mt-4 space-y-2 border-b border-black/10 pb-4 text-sm">
          {order.items.map((item, idx) => (
            <li key={`${item.product_name}-${idx}`} className="flex justify-between gap-4">
              <span>
                {item.product_name}
                {item.variant_title ? ` (${item.variant_title})` : ""} × {item.quantity}
              </span>
              <span className="font-medium tabular-nums">
                {formatStorePrice(item.line_total_minor, order.currency)}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-4 grid gap-1.5 text-xs">
          <div className="flex justify-between">
            <span className="opacity-65">Subtotal</span>
            <span className="tabular-nums">
              {formatStorePrice(order.subtotal_minor, order.currency)}
            </span>
          </div>
          {BigInt(order.discount_minor) > 0n ? (
            <div className="flex justify-between text-emerald-700">
              <span>Discount</span>
              <span className="tabular-nums">
                −{formatStorePrice(order.discount_minor, order.currency)}
              </span>
            </div>
          ) : null}
          <div className="flex justify-between">
            <span className="opacity-65">Shipping ({order.shipping_method_name})</span>
            <span className="tabular-nums">
              {formatStorePrice(order.shipping_minor, order.currency)}
            </span>
          </div>
          {BigInt(order.tax_minor) > 0n ? (
            <div className="flex justify-between">
              <span className="opacity-65">Tax</span>
              <span className="tabular-nums">
                {formatStorePrice(order.tax_minor, order.currency)}
              </span>
            </div>
          ) : null}
          <div className="flex justify-between border-t border-black/10 pt-2 text-sm font-semibold">
            <span>Total</span>
            <span className="tabular-nums">
              {formatStorePrice(order.total_minor, order.currency)}
            </span>
          </div>
        </div>

        {order.tracking_number ? (
          <div className="mt-4 rounded-xl bg-black/[0.03] px-4 py-3 text-xs">
            <p className="font-semibold">Tracking</p>
            <p className="mt-0.5 opacity-75">
              {order.tracking_carrier ? `${order.tracking_carrier}: ` : ""}
              {order.tracking_number}
              {order.tracking_url && /^https?:\/\//i.test(order.tracking_url) ? (
                <>
                  {" "}
                  ·{" "}
                  <a
                    href={order.tracking_url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="underline underline-offset-4"
                  >
                    Track package
                  </a>
                </>
              ) : null}
            </p>
          </div>
        ) : null}

        {order.entitlements && order.entitlements.length > 0 ? (
          <div className="mt-4 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
            <p className="text-xs font-semibold text-emerald-900">Digital downloads</p>
            {order.entitlements.map((ent) => (
              <div
                key={ent.id}
                className="flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <span className="font-medium text-emerald-950">
                  {ent.file_name}
                  {ent.download_limit !== null
                    ? ` (${ent.download_count}/${ent.download_limit} downloads)`
                    : ""}
                </span>
                <button
                  type="button"
                  onClick={() => handleDownload(order.order_number, lookupTok, ent.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#13382C] px-3 py-1.5 font-medium text-white"
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-5 py-10 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Order lookup &amp; history</h1>
      <p className="mt-1 text-sm opacity-65">
        Enter your order number and private lookup token from your order confirmation link.
      </p>

      {dlError ? (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {dlError}
        </div>
      ) : null}

      <form
        action={`${basePath}/orders`}
        method="get"
        className="mt-6 grid grid-cols-1 gap-3 rounded-2xl border border-black/10 bg-white p-5 sm:grid-cols-12"
      >
        <input
          type="text"
          name="order"
          required
          value={orderNumber}
          onChange={(e) => setOrderNumber(e.target.value)}
          placeholder="Order number (e.g. SP-202612-A1B2C3)"
          className="rounded-xl border border-black/15 px-3 py-2 text-sm sm:col-span-5"
        />
        <input
          type="text"
          name="token"
          required
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Private lookup token"
          className="rounded-xl border border-black/15 px-3 py-2 text-sm sm:col-span-5"
        />
        <button
          type="submit"
          className="rounded-xl px-4 py-2 text-sm font-semibold text-white sm:col-span-2"
          style={{ backgroundColor: primaryColor }}
        >
          Find
        </button>
      </form>

      {initialError ? (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {initialError}
        </div>
      ) : null}

      {initialOrder ? (
        <div className="mt-6">{renderOrderCard(initialOrder, initialToken)}</div>
      ) : null}

      {authenticatedOrders.length > 0 ? (
        <div className="mt-10 space-y-4">
          <h2 className="text-lg font-semibold">Your account orders</h2>
          {authenticatedOrders.map((ord) => renderOrderCard(ord, ""))}
        </div>
      ) : null}
    </div>
  );
}
