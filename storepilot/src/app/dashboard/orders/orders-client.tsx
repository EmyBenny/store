"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Download, Search, ShoppingBag } from "lucide-react";
import { formatStorePrice } from "@/components/storefront/storefront-product-grid";
import type { OrderRecord } from "@/types/commerce";

interface OrdersClientProps {
  orders: OrderRecord[];
  error: string | null;
}

const PAYMENT_BADGES: Record<string, string> = {
  paid: "bg-[#E3EFE8] text-[#13382C]",
  pending: "bg-amber-50 text-amber-800",
  processing: "bg-blue-50 text-blue-800",
  failed: "bg-rose-50 text-rose-800",
  refunded: "bg-slate-100 text-slate-700",
  partially_refunded: "bg-orange-50 text-orange-800",
  disputed: "bg-rose-100 text-rose-900",
};

const TABS = [
  { key: "all", label: "All orders" },
  { key: "unfulfilled", label: "Unfulfilled" },
  { key: "processing", label: "Processing" },
  { key: "shipped", label: "Shipped" },
  { key: "delivered", label: "Delivered" },
  { key: "cancelled", label: "Cancelled" },
] as const;

export function OrdersClient({ orders, error }: OrdersClientProps) {
  const [tab, setTab] = useState<string>("all");
  const [paymentFilter, setPaymentFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (tab !== "all" && o.fulfilment_status !== tab) return false;
      if (paymentFilter !== "all" && o.payment_status !== paymentFilter) return false;
      if (fromDate && o.created_at.slice(0, 10) < fromDate) return false;
      if (toDate && o.created_at.slice(0, 10) > toDate) return false;
      if (q) {
        const hay = `${o.order_number} ${o.customer_email} ${o.customer_first_name} ${o.customer_last_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, tab, paymentFilter, search, fromDate, toDate]);

  const exportUrl = `/api/orders/export?payment=${encodeURIComponent(paymentFilter)}&fulfilment=${encodeURIComponent(tab)}&q=${encodeURIComponent(search)}`;

  return (
    <div className="space-y-5">
      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === t.key
                  ? "bg-[#13382C] text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <a
          href={exportUrl}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
        >
          <Download className="h-3.5 w-3.5" /> Export CSV
        </a>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-12">
        <div className="relative sm:col-span-5">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, name, or email..."
            className="w-full rounded-xl border border-slate-200 bg-[#F6F8F6] py-2 pl-9 pr-3 text-xs focus:border-[#13382C] focus:outline-none"
          />
        </div>
        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs sm:col-span-3"
        >
          <option value="all">All payment states</option>
          <option value="paid">Paid</option>
          <option value="pending">Pending</option>
          <option value="processing">Processing</option>
          <option value="failed">Failed</option>
          <option value="partially_refunded">Partially refunded</option>
          <option value="refunded">Refunded</option>
        </select>
        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          aria-label="From date"
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs sm:col-span-2"
        />
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          aria-label="To date"
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs sm:col-span-2"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E3EFE8] text-[#13382C]">
            <ShoppingBag className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-slate-900">No orders found</h2>
          <p className="mt-1 text-xs text-slate-500">
            {orders.length === 0
              ? "Orders will appear here automatically as customers check out from your storefront."
              : "Try adjusting your search or status filters."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-[#F6F8F6] text-xs font-medium text-slate-500">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3">Fulfilment</th>
                <th className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((o) => (
                <tr key={o.id} className="hover:bg-[#F6F8F6]/60">
                  <td className="px-4 py-3">
                    <Link
                      href={`/dashboard/orders/${o.id}`}
                      className="font-mono text-xs font-semibold text-[#13382C] hover:underline"
                    >
                      {o.order_number}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-xs font-medium text-slate-900">
                      {o.customer_first_name} {o.customer_last_name}
                    </p>
                    <p className="text-[11px] text-slate-500">{o.customer_email}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                    {new Date(o.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium capitalize ${
                        PAYMENT_BADGES[o.payment_status] ?? "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {o.payment_status.replace(/_/g, " ")}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium capitalize text-slate-700">
                      {o.fulfilment_status.replace(/_/g, " ")}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right text-xs font-semibold text-slate-900 tabular-nums">
                    {formatStorePrice(o.total_minor, o.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
