"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Grid2x2, List, Package, Plus, Search, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getPublicLogoUrl } from "@/config/business";
import { createMoney, formatMoney, isSupportedCurrency } from "@/lib/money";
import {
  bulkUpdateProductStatusAction,
  deleteProductAction,
  duplicateProductAction,
  updateProductStatusAction,
} from "@/modules/catalog/actions";
import type { ActionResult } from "@/types/auth";
import type { CategoryRecord, ProductListItem } from "@/types/catalog";

interface ProductsClientProps {
  tenantId: string;
  canWrite: boolean;
  canDelete: boolean;
  products: ProductListItem[];
  categories: CategoryRecord[];
  initialSearch: string;
  initialStatus: string;
  initialCategoryId: string;
  initialSort: string;
}

function fmtPrice(minor: string, currency: string): string {
  const amt = BigInt(minor || "0");
  if (isSupportedCurrency(currency)) return formatMoney(createMoney(amt, currency));
  return `${currency} ${minor}`;
}

export function ProductsClient({
  tenantId,
  canWrite,
  canDelete,
  products,
  categories,
  initialSearch,
  initialStatus,
  initialCategoryId,
  initialSort,
}: ProductsClientProps) {
  const router = useRouter();
  const [view, setView] = useState<"table" | "grid">("table");
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState(initialStatus);
  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [sort, setSort] = useState(initialSort);
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [isPending, startTransition] = useTransition();

  function applyFilters(next?: {
    search?: string;
    status?: string;
    categoryId?: string;
    sort?: string;
  }) {
    const params = new URLSearchParams();
    const s = next?.search ?? search;
    const st = next?.status ?? status;
    const c = next?.categoryId ?? categoryId;
    const so = next?.sort ?? sort;
    if (s.trim()) params.set("q", s.trim());
    if (st) params.set("status", st);
    if (c) params.set("category", c);
    if (so && so !== "newest") params.set("sort", so);
    router.push(`/dashboard/products${params.toString() ? `?${params.toString()}` : ""}`);
  }

  function runAction(fn: () => Promise<ActionResult>) {
    setFeedback(null);
    startTransition(async () => {
      const res = await fn();
      setFeedback(res);
      if (res.ok) {
        setSelected([]);
        router.refresh();
      }
    });
  }

  function toggleAll(checked: boolean) {
    setSelected(checked ? products.map((p) => p.id) : []);
  }

  function toggleOne(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <div className="space-y-5">
      {feedback?.message ? (
        <Alert tone={feedback.ok ? "success" : "error"}>{feedback.message}</Alert>
      ) : null}

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") applyFilters({ search: e.currentTarget.value });
              }}
              placeholder="Search name, SKU, or brand"
              className="h-9 w-full rounded-full border border-slate-200 bg-[#F6F8F6] pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#13382C] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              applyFilters({ status: e.target.value });
            }}
            aria-label="Filter by status"
            className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-800 focus:border-blue-700 focus:outline-none"
          >
            <option value="">All statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>

          <select
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              applyFilters({ categoryId: e.target.value });
            }}
            aria-label="Filter by category"
            className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-800 focus:border-blue-700 focus:outline-none"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              applyFilters({ sort: e.target.value });
            }}
            aria-label="Sort products"
            className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-800 focus:border-blue-700 focus:outline-none"
          >
            <option value="newest">Newest first</option>
            <option value="name_asc">Name (A–Z)</option>
            <option value="price_asc">Price (Low–High)</option>
            <option value="price_desc">Price (High–Low)</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
            <button
              type="button"
              onClick={() => setView("table")}
              aria-label="Table view"
              className={`rounded-md p-1.5 ${view === "table" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"}`}
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setView("grid")}
              aria-label="Grid view"
              className={`rounded-md p-1.5 ${view === "grid" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"}`}
            >
              <Grid2x2 className="h-4 w-4" />
            </button>
          </div>
          {canWrite ? (
            <Link
              href="/dashboard/products/new"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#13382C] px-3.5 text-sm font-medium text-white transition-colors hover:bg-[#0D281F] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Add product
            </Link>
          ) : null}
        </div>
      </div>

      {/* Bulk action bar */}
      {selected.length > 0 && canWrite ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#13382C]/20 bg-[#E8F0EC] px-4 py-2.5 text-sm">
          <span className="font-medium text-[#13382C] tabular-nums">
            {selected.length} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {(["published", "draft", "archived"] as const).map((nextStatus) => (
              <Button
                key={nextStatus}
                size="sm"
                variant="secondary"
                disabled={isPending}
                onClick={() => {
                  const fd = new FormData();
                  fd.set("tenantId", tenantId);
                  fd.set("status", nextStatus);
                  for (const id of selected) fd.append("productIds", id);
                  runAction(() => bulkUpdateProductStatusAction(fd));
                }}
              >
                Mark {nextStatus}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Empty State */}
      {products.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <Package className="mx-auto h-7 w-7 text-slate-400" />
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            No products found
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Add your first physical or digital product to populate your catalog and storefront.
          </p>
          {canWrite ? (
            <Link
              href="/dashboard/products/new"
              className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#13382C] px-4 text-sm font-medium text-white hover:bg-[#0D281F]"
            >
              <Plus className="h-4 w-4" />
              Add product
            </Link>
          ) : null}
        </section>
      ) : view === "table" ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  {canWrite ? (
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selected.length === products.length && products.length > 0}
                        onChange={(e) => toggleAll(e.target.checked)}
                        aria-label="Select all products"
                        className="h-4 w-4 rounded border-slate-300 text-blue-700"
                      />
                    </th>
                  ) : null}
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Inventory</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Category</th>
                  {canWrite ? <th className="px-4 py-3 text-right">Actions</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {products.map((product) => {
                  const imgUrl = getPublicLogoUrl(product.primary_image_path);
                  return (
                    <tr key={product.id} className="hover:bg-slate-50/60">
                      {canWrite ? (
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={selected.includes(product.id)}
                            onChange={() => toggleOne(product.id)}
                            aria-label={`Select ${product.name}`}
                            className="h-4 w-4 rounded border-slate-300 text-blue-700"
                          />
                        </td>
                      ) : null}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {imgUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={imgUrl}
                              alt={product.name}
                              className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 object-cover bg-slate-50"
                            />
                          ) : (
                            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400">
                              <Package className="h-4 w-4" />
                            </span>
                          )}
                          <div className="min-w-0">
                            <Link
                              href={`/dashboard/products/${product.id}`}
                              className="font-medium text-slate-900 hover:text-blue-700 truncate block"
                            >
                              {product.name}
                            </Link>
                            <p className="text-xs text-slate-500">
                              {product.sku ? <span className="font-mono">{product.sku} · </span> : null}
                              <span className="capitalize">{product.product_type}</span>
                              {product.variant_count > 0 ? ` · ${product.variant_count} variants` : ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-xs font-medium capitalize ${
                            product.status === "published"
                              ? "text-emerald-700"
                              : product.status === "archived"
                                ? "text-slate-400"
                                : "text-amber-700"
                          }`}
                        >
                          {product.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums">
                        {product.product_type === "digital" ? (
                          <span className="text-slate-500">Digital file</span>
                        ) : (
                          <span
                            className={
                              product.stock_status === "out_of_stock"
                                ? "font-medium text-red-700"
                                : product.stock_status === "low_stock"
                                  ? "font-medium text-amber-700"
                                  : "text-slate-700"
                            }
                          >
                            {product.total_available} available
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {fmtPrice(product.sale_price_minor ?? product.price_minor, product.currency)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {product.category_name ?? "—"}
                      </td>
                      {canWrite ? (
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={isPending}
                              title="Duplicate product"
                              onClick={() => {
                                const fd = new FormData();
                                fd.set("tenantId", tenantId);
                                fd.set("productId", product.id);
                                runAction(() => duplicateProductAction(fd));
                              }}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            {product.status !== "archived" ? (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => {
                                  const fd = new FormData();
                                  fd.set("tenantId", tenantId);
                                  fd.set("productId", product.id);
                                  fd.set("status", "archived");
                                  runAction(() => updateProductStatusAction(fd));
                                }}
                                className="inline-flex h-8 items-center rounded-md border border-slate-200 px-2 text-xs text-slate-600 hover:bg-slate-50"
                              >
                                Archive
                              </button>
                            ) : null}
                            {canDelete ? (
                              <button
                                type="button"
                                disabled={isPending}
                                title="Delete product"
                                onClick={() => {
                                  const fd = new FormData();
                                  fd.set("tenantId", tenantId);
                                  fd.set("productId", product.id);
                                  runAction(() => deleteProductAction(fd));
                                }}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-red-200 text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            ) : null}
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => {
            const imgUrl = getPublicLogoUrl(product.primary_image_path);
            return (
              <Link
                key={product.id}
                href={`/dashboard/products/${product.id}`}
                className="group overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300"
              >
                <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                  {imgUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={imgUrl}
                      alt={product.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-400">
                      <Package className="h-8 w-8" />
                    </div>
                  )}
                </div>
                <div className="p-4">
                  <p className="text-xs text-slate-500 capitalize">
                    {product.status} · {product.product_type}
                  </p>
                  <p className="mt-1 truncate font-medium text-slate-900">{product.name}</p>
                  <p className="mt-1.5 text-sm font-semibold text-slate-900 tabular-nums">
                    {fmtPrice(product.sale_price_minor ?? product.price_minor, product.currency)}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
