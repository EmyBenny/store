"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, History, PackageCheck, PackageX, TriangleAlert } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { computeInventoryValuation } from "@/lib/catalog/pricing";
import { createMoney, formatMoney, isSupportedCurrency } from "@/lib/money";
import {
  adjustInventoryStockAction,
  updateLowStockThresholdAction,
} from "@/modules/catalog/actions";
import type { ActionResult } from "@/types/auth";
import type { InventoryItemDetail, StockMovementRecord } from "@/types/catalog";

interface InventoryClientProps {
  tenantId: string;
  canWrite: boolean;
  items: InventoryItemDetail[];
  movements: StockMovementRecord[];
}

function fmtCurrency(minor: bigint, currency: string): string {
  if (isSupportedCurrency(currency)) return formatMoney(createMoney(minor, currency));
  return `${currency} ${minor.toString()}`;
}

export function InventoryClient({
  tenantId,
  canWrite,
  items,
  movements,
}: InventoryClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [selectedItem, setSelectedItem] = useState<InventoryItemDetail | null>(null);
  const [filter, setFilter] = useState<"all" | "low_stock" | "out_of_stock">("all");
  const [movementType, setMovementType] = useState<"addition" | "reduction" | "adjustment" | "incoming">("addition");
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState("");

  const valuationByCurrency = computeInventoryValuation(items);
  const valuationEntries = Object.entries(valuationByCurrency);

  const inStockCount = items.filter((i) => i.stock_status === "in_stock").length;
  const lowStockCount = items.filter((i) => i.stock_status === "low_stock").length;
  const outOfStockCount = items.filter((i) => i.stock_status === "out_of_stock").length;

  const filteredItems = items.filter((item) => {
    if (filter === "low_stock") return item.stock_status === "low_stock";
    if (filter === "out_of_stock") return item.stock_status === "out_of_stock";
    return true;
  });

  function submitAdjustment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedItem) return;
    setFeedback(null);
    const parsedQty = Number.parseInt(quantity, 10);
    if (!Number.isInteger(parsedQty) || parsedQty === 0) {
      setFeedback({ ok: false, message: "Enter a non-zero whole number." });
      return;
    }

    const signedDelta =
      movementType === "reduction" ? -Math.abs(parsedQty) : movementType === "addition" || movementType === "incoming" ? Math.abs(parsedQty) : parsedQty;

    const fd = new FormData();
    fd.set("inventoryItemId", selectedItem.id);
    fd.set("movementType", movementType);
    fd.set("quantityDelta", String(signedDelta));
    fd.set("reason", reason);

    startTransition(async () => {
      const res = await adjustInventoryStockAction(fd);
      setFeedback(res);
      if (res.ok) {
        setSelectedItem(null);
        setReason("");
        setQuantity("1");
        router.refresh();
      }
    });
  }

  function updateThreshold(item: InventoryItemDetail, nextValue: string) {
    setFeedback(null);
    const fd = new FormData();
    fd.set("tenantId", tenantId);
    fd.set("inventoryItemId", item.id);
    fd.set("threshold", nextValue);
    startTransition(async () => {
      const res = await updateLowStockThresholdAction(fd);
      setFeedback(res);
      if (res.ok) router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {feedback?.message ? (
        <Alert tone={feedback.ok ? "success" : "error"}>{feedback.message}</Alert>
      ) : null}

      {/* Summary metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Inventory value (cost)</span>
          </div>
          <div className="mt-2 space-y-1">
            {valuationEntries.length === 0 ? (
              <p className="text-2xl font-semibold tabular-nums text-slate-900">0.00</p>
            ) : (
              valuationEntries.map(([currency, amount]) => (
                <p key={currency} className="text-2xl font-semibold tabular-nums text-slate-900">
                  {fmtCurrency(amount, currency)}
                </p>
              ))
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">Available physical units &times; cost price</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>In stock</span>
            <PackageCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">{inStockCount}</p>
          <p className="mt-1 text-xs text-slate-500">Tracked SKUs above threshold</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Low stock</span>
            <TriangleAlert className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">{lowStockCount}</p>
          <p className="mt-1 text-xs text-slate-500">At or below alert threshold</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Out of stock</span>
            <PackageX className="h-4 w-4 text-rose-600" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">{outOfStockCount}</p>
          <p className="mt-1 text-xs text-slate-500">Zero available units</p>
        </div>
      </div>

      {/* Inline Stock Adjustment Modal / Drawer */}
      {selectedItem ? (
        <section className="rounded-xl border border-slate-900 bg-white p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Adjust stock: {selectedItem.product_name}
                {selectedItem.variant_title ? ` — ${selectedItem.variant_title}` : ""}
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Location: {selectedItem.location_name} · Available:{" "}
                <span className="font-mono font-semibold tabular-nums">
                  {selectedItem.quantity_available}
                </span>
              </p>
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={() => setSelectedItem(null)}>
              Cancel
            </Button>
          </div>

          <form onSubmit={submitAdjustment} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-700">Movement type</label>
              <select
                value={movementType}
                onChange={(e) => setMovementType(e.target.value as typeof movementType)}
                className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="addition">Restock / Addition (+)</option>
                <option value="reduction">Reduction / Damage (-)</option>
                <option value="adjustment">Manual correction (+/-)</option>
                <option value="incoming">Incoming shipment (+)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Quantity</label>
              <input
                type="number"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Reason</label>
              <input
                type="text"
                maxLength={240}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Supplier delivery, count variance..."
                className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="flex items-end">
              <Button type="submit" disabled={isPending} className="w-full">
                Record movement
              </Button>
            </div>
          </form>
        </section>
      ) : null}

      {/* Inventory Table */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">Stock levels</h2>
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
            {(
              [
                ["all", "All"],
                ["low_stock", "Low stock"],
                ["out_of_stock", "Out of stock"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  filter === key
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">No inventory items match this view</p>
            <p className="mt-1 text-xs text-slate-500">
              Physical products automatically create tracked stock rows when added.
            </p>
            <Link
              href="/dashboard/products/new"
              className="mt-4 inline-flex items-center rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              Add physical product
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-6 py-3">Product / Variant</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3 text-right">Available</th>
                  <th className="px-4 py-3 text-right">Reserved</th>
                  <th className="px-4 py-3 text-right">Incoming</th>
                  <th className="px-4 py-3 text-right">Threshold</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredItems.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/60">
                    <td className="px-6 py-3.5">
                      <Link
                        href={`/dashboard/products/${item.product_id}`}
                        className="font-medium text-slate-900 hover:underline"
                      >
                        {item.product_name}
                      </Link>
                      {item.variant_title ? (
                        <p className="text-xs text-slate-500">{item.variant_title}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                      {item.variant_sku || item.product_sku || "—"}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {item.quantity_available}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-slate-600">
                      {item.quantity_reserved}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-slate-600">
                      {item.quantity_incoming}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {canWrite ? (
                        <input
                          type="number"
                          min={0}
                          max={100000}
                          defaultValue={item.low_stock_threshold}
                          onBlur={(e) => {
                            if (e.target.value !== String(item.low_stock_threshold)) {
                              updateThreshold(item, e.target.value);
                            }
                          }}
                          className="w-16 rounded border border-slate-200 px-2 py-1 text-right font-mono text-xs tabular-nums text-slate-800"
                        />
                      ) : (
                        <span className="font-mono text-xs tabular-nums text-slate-600">
                          {item.low_stock_threshold}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium">
                      {item.stock_status === "in_stock" ? (
                        <span className="text-emerald-700">In stock</span>
                      ) : item.stock_status === "low_stock" ? (
                        <span className="text-amber-700">Low stock</span>
                      ) : (
                        <span className="text-rose-700">Out of stock</span>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      {canWrite ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => setSelectedItem(item)}
                        >
                          <ArrowLeftRight className="mr-1.5 h-3.5 w-3.5" />
                          Adjust
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Immutable Stock Movements Ledger */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <History className="h-4 w-4 text-slate-600" />
            Stock movement history
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Immutable append-only ledger of the 50 most recent inventory changes.
          </p>
        </div>

        {movements.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-slate-500">
            No stock movements recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-6 py-3">Date</th>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Delta</th>
                  <th className="px-4 py-3 text-right">Before &rarr; After</th>
                  <th className="px-6 py-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-6 py-3 font-mono text-xs text-slate-500">
                      {new Date(m.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {m.product_name}
                      {m.variant_title ? (
                        <span className="ml-1 text-xs font-normal text-slate-500">
                          ({m.variant_title})
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-xs capitalize text-slate-700">
                      {m.movement_type}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums ${
                        m.quantity_delta >= 0 ? "text-emerald-700" : "text-rose-700"
                      }`}
                    >
                      {m.quantity_delta >= 0 ? `+${m.quantity_delta}` : m.quantity_delta}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600">
                      {m.quantity_before} &rarr; {m.quantity_after}
                    </td>
                    <td className="px-6 py-3 text-xs text-slate-600">{m.reason ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
