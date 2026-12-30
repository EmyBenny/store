"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Package, ShoppingBag, Trash2 } from "lucide-react";
import { getPublicLogoUrl } from "@/config/business";
import { buildStorefrontHref } from "@/components/storefront/storefront-shell";
import { formatStorePrice } from "@/components/storefront/storefront-product-grid";
import type { CartView } from "@/types/commerce";

interface CartClientProps {
  tenantKey: string;
  basePath: string;
  previewToken?: string | null;
  primaryColor: string;
}

export function CartClient({ tenantKey, basePath, previewToken, primaryColor }: CartClientProps) {
  const [cart, setCart] = useState<CartView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function refreshCart() {
    setError(null);
    try {
      const res = await fetch(`/api/storefront/${encodeURIComponent(tenantKey)}/cart`, {
        cache: "no-store",
      });
      const json = (await res.json().catch(() => null)) as CartView & { error?: string };
      if (!res.ok) {
        setError(json?.error || "Could not load your cart.");
      } else {
        setCart(json);
      }
    } catch {
      setError("Network error while loading cart.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshCart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantKey]);

  async function updateQty(cartItemId: string, quantity: number) {
    setBusyId(cartItemId);
    setError(null);
    try {
      const res = await fetch(`/api/storefront/${encodeURIComponent(tenantKey)}/cart`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cartItemId, quantity }),
      });
      const json = (await res.json().catch(() => null)) as CartView & { error?: string };
      if (!res.ok) setError(json?.error || "Could not update item quantity.");
      else setCart(json);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  async function clearCart() {
    setBusyId("clear");
    setError(null);
    try {
      const res = await fetch(`/api/storefront/${encodeURIComponent(tenantKey)}/cart`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => null)) as CartView;
      if (res.ok) setCart(json);
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-5 py-12">
        <p className="text-sm opacity-60">Loading your cart...</p>
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-16 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-black/5">
          <ShoppingBag className="h-5 w-5 opacity-55" />
        </div>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">Your cart is empty</h1>
        <p className="mt-2 text-sm opacity-65">
          Explore our catalog and add items to begin checkout.
        </p>
        {error ? <p className="mt-3 text-xs text-rose-700">{error}</p> : null}
        <Link
          href={buildStorefrontHref(basePath, "/shop", previewToken)}
          className="mt-6 inline-flex rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
          style={{ backgroundColor: primaryColor }}
        >
          Continue shopping
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-5 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-black/10 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Shopping Cart</h1>
          <p className="mt-1 text-xs opacity-65 tabular-nums">
            {cart.item_count} {cart.item_count === 1 ? "item" : "items"}
          </p>
        </div>
        <button
          type="button"
          disabled={busyId === "clear"}
          onClick={clearCart}
          className="inline-flex items-center gap-1.5 text-xs font-medium opacity-65 hover:opacity-100"
        >
          <Trash2 className="h-3.5 w-3.5" /> Clear cart
        </button>
      </div>

      {error ? (
        <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      ) : null}

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-8">
          {cart.items.map((item) => {
            const imgUrl = item.image_path ? getPublicLogoUrl(item.image_path) : null;
            return (
              <div
                key={item.id}
                className="flex items-start gap-4 rounded-2xl border border-black/10 bg-white p-4"
              >
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-black/5">
                  {imgUrl ? (
                    <img
                      src={imgUrl}
                      alt={item.product_name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center opacity-30">
                      <Package className="h-5 w-5" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <Link
                        href={buildStorefrontHref(
                          basePath,
                          `/products/${encodeURIComponent(item.product_slug)}`,
                          previewToken,
                        )}
                        className="text-sm font-semibold hover:underline"
                      >
                        {item.product_name}
                      </Link>
                      {item.variant_title ? (
                        <p className="text-xs opacity-65">{item.variant_title}</p>
                      ) : null}
                      {!item.available ? (
                        <p className="mt-1 text-xs font-medium text-rose-700">
                          Out of stock or exceeds available inventory
                        </p>
                      ) : null}
                    </div>
                    <p className="text-sm font-semibold tabular-nums">
                      {formatStorePrice(item.line_total_minor, item.currency)}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-4">
                    <div className="inline-flex items-center rounded-lg border border-black/15">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => updateQty(item.id, item.quantity - 1)}
                        className="px-2.5 py-1 text-xs font-medium hover:bg-black/5"
                        aria-label="Decrease quantity"
                      >
                        −
                      </button>
                      <span className="min-w-[2rem] text-center text-xs font-semibold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={
                          busyId === item.id ||
                          (item.max_available !== null && item.quantity >= item.max_available)
                        }
                        onClick={() => updateQty(item.id, item.quantity + 1)}
                        className="px-2.5 py-1 text-xs font-medium hover:bg-black/5 disabled:opacity-40"
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => updateQty(item.id, 0)}
                      className="text-xs text-rose-700 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <aside className="lg:col-span-4">
          <div className="rounded-2xl border border-black/10 bg-white p-5">
            <h2 className="text-sm font-semibold">Order summary</h2>
            <div className="mt-4 space-y-2 border-b border-black/10 pb-4 text-sm">
              <div className="flex justify-between">
                <span className="opacity-65">Subtotal</span>
                <span className="font-semibold tabular-nums">
                  {formatStorePrice(cart.subtotal_minor, cart.currency)}
                </span>
              </div>
              <p className="text-xs opacity-55">
                Shipping, discounts, and applicable taxes are calculated at checkout.
              </p>
            </div>
            <Link
              href={buildStorefrontHref(basePath, "/checkout", previewToken)}
              className="mt-5 block w-full rounded-xl px-4 py-3 text-center text-sm font-semibold text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: primaryColor }}
            >
              Proceed to checkout
            </Link>
            <Link
              href={buildStorefrontHref(basePath, "/shop", previewToken)}
              className="mt-3 block text-center text-xs opacity-65 hover:underline"
            >
              Continue shopping
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
