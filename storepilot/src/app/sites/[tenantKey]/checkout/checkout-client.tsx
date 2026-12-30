"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { buildStorefrontHref } from "@/components/storefront/storefront-shell";
import { formatStorePrice } from "@/components/storefront/storefront-product-grid";
import type { CartView, ShippingMethodRecord, TaxSettingsRecord } from "@/types/commerce";

interface CheckoutClientProps {
  tenantKey: string;
  basePath: string;
  previewToken?: string | null;
  primaryColor: string;
  paymentConfigured: boolean;
  shippingMethods: ShippingMethodRecord[];
  taxSettings: TaxSettingsRecord;
}

export function CheckoutClient({
  tenantKey,
  basePath,
  previewToken,
  primaryColor,
  paymentConfigured,
  shippingMethods,
  taxSettings,
}: CheckoutClientProps) {
  const router = useRouter();
  const [cart, setCart] = useState<CartView | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [customerEmail, setCustomerEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [city, setCity] = useState("");
  const [stateRegion, setStateRegion] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [countryCode, setCountryCode] = useState("NG");
  const [deliveryInstructions, setDeliveryInstructions] = useState("");
  const [discountCode, setDiscountCode] = useState("");
  const [shippingMethodId, setShippingMethodId] = useState(shippingMethods[0]?.id ?? "");

  const idempotencyKey = useMemo(
    () => `chk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
    [],
  );

  useEffect(() => {
    fetch(`/api/storefront/${encodeURIComponent(tenantKey)}/cart`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data: CartView) => setCart(data))
      .catch(() => setError("Could not load your cart."))
      .finally(() => setLoading(false));
  }, [tenantKey]);

  const selectedShipping = shippingMethods.find((s) => s.id === shippingMethodId) ?? null;

  const subtotalMinor = BigInt(cart?.subtotal_minor ?? "0");
  const shippingMinor =
    cart?.has_physical_items && selectedShipping && selectedShipping.method_type === "flat_rate"
      ? BigInt(selectedShipping.amount_minor)
      : 0n;
  const taxMinor =
    taxSettings.is_enabled && taxSettings.rate_bps > 0
      ? taxSettings.prices_include_tax
        ? (subtotalMinor * BigInt(taxSettings.rate_bps)) / (10000n + BigInt(taxSettings.rate_bps))
        : (subtotalMinor * BigInt(taxSettings.rate_bps)) / 10000n
      : 0n;
  const estimatedTotal =
    subtotalMinor + shippingMinor + (taxSettings.prices_include_tax ? 0n : taxMinor);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/storefront/${encodeURIComponent(tenantKey)}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerEmail,
          firstName,
          lastName,
          phone,
          addressLine1,
          addressLine2,
          city,
          state: stateRegion,
          postalCode,
          countryCode,
          deliveryInstructions,
          shippingMethodId: cart?.has_physical_items ? shippingMethodId || null : null,
          discountCode,
          idempotencyKey,
          previewToken,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        error?: string;
        orderNumber?: string;
        lookupToken?: string;
        paymentRequired?: boolean;
        authorizationUrl?: string;
      } | null;

      if (!res.ok) {
        setError(json?.error || "Checkout could not be completed.");
        setSubmitting(false);
        return;
      }

      if (json?.paymentRequired && json.authorizationUrl) {
        window.location.href = json.authorizationUrl;
        return;
      }

      if (json?.orderNumber && json.lookupToken) {
        router.push(
          buildStorefrontHref(
            basePath,
            `/orders?order=${encodeURIComponent(json.orderNumber)}&token=${encodeURIComponent(json.lookupToken)}`,
            previewToken,
          ),
        );
      }
    } catch {
      setError("Network error while placing order. Please try again.");
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-5 py-12">
        <p className="text-sm opacity-60">Loading checkout...</p>
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-16 text-center">
        <h1 className="text-2xl font-semibold">Nothing to check out</h1>
        <p className="mt-2 text-sm opacity-65">Your cart is currently empty.</p>
        <Link
          href={buildStorefrontHref(basePath, "/shop", previewToken)}
          className="mt-6 inline-flex rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
          style={{ backgroundColor: primaryColor }}
        >
          Browse products
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Checkout</h1>

      {!paymentConfigured ? (
        <div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          Online payment is not yet configured for this store.
        </div>
      ) : null}

      {error ? (
        <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-2xl border border-black/10 bg-white p-5">
            <h2 className="text-sm font-semibold">Contact details</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium opacity-75">Email address</span>
                <input
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium opacity-75">First name</span>
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium opacity-75">Last name</span>
                <input
                  type="text"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 px-3 py-2 text-sm"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium opacity-75">Phone number</span>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 px-3 py-2 text-sm"
                />
              </label>
            </div>
          </section>

          {cart.has_physical_items ? (
            <>
              <section className="rounded-2xl border border-black/10 bg-white p-5">
                <h2 className="text-sm font-semibold">Shipping address</h2>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="block sm:col-span-2">
                    <span className="text-xs font-medium opacity-75">Street address</span>
                    <input
                      type="text"
                      required
                      value={addressLine1}
                      onChange={(e) => setAddressLine1(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-black/15 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="text-xs font-medium opacity-75">Apartment / Suite (optional)</span>
                    <input
                      type="text"
                      value={addressLine2}
                      onChange={(e) => setAddressLine2(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-black/15 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium opacity-75">City</span>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-black/15 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium opacity-75">State / Province</span>
                    <input
                      type="text"
                      value={stateRegion}
                      onChange={(e) => setStateRegion(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-black/15 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium opacity-75">Postal code</span>
                    <input
                      type="text"
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-black/15 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium opacity-75">Country code (ISO-2)</span>
                    <input
                      type="text"
                      maxLength={2}
                      required
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
                      className="mt-1 w-full rounded-xl border border-black/15 px-3 py-2 text-sm uppercase"
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="text-xs font-medium opacity-75">Delivery instructions (optional)</span>
                    <textarea
                      rows={2}
                      value={deliveryInstructions}
                      onChange={(e) => setDeliveryInstructions(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-black/15 px-3 py-2 text-sm"
                    />
                  </label>
                </div>
              </section>

              <section className="rounded-2xl border border-black/10 bg-white p-5">
                <h2 className="text-sm font-semibold">Delivery method</h2>
                {shippingMethods.length === 0 ? (
                  <p className="mt-3 text-xs text-amber-800">
                    No shipping methods are configured yet for this store.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {shippingMethods.map((m) => (
                      <label
                        key={m.id}
                        className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-black/15 px-4 py-3 text-sm"
                      >
                        <span className="flex items-center gap-3">
                          <input
                            type="radio"
                            name="shippingMethod"
                            checked={shippingMethodId === m.id}
                            onChange={() => setShippingMethodId(m.id)}
                          />
                          <span>
                            <span className="block font-medium">{m.name}</span>
                            {m.estimated_delivery ? (
                              <span className="block text-xs opacity-60">{m.estimated_delivery}</span>
                            ) : null}
                          </span>
                        </span>
                        <span className="font-semibold tabular-nums">
                          {m.method_type === "flat_rate"
                            ? formatStorePrice(m.amount_minor, m.currency)
                            : m.method_type === "pickup"
                              ? "Pickup"
                              : "Free"}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : (
            <section className="rounded-2xl border border-black/10 bg-white p-5">
              <h2 className="text-sm font-semibold">Digital delivery</h2>
              <p className="mt-1.5 text-xs opacity-70">
                Your cart contains digital items only. Download links unlock immediately after
                verified payment.
              </p>
            </section>
          )}
        </div>

        <aside className="lg:col-span-5">
          <div className="sticky top-20 rounded-2xl border border-black/10 bg-white p-5">
            <h2 className="text-sm font-semibold">Order review</h2>
            <ul className="mt-4 space-y-3 border-b border-black/10 pb-4">
              {cart.items.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 text-xs">
                  <div>
                    <p className="font-medium">{item.product_name}</p>
                    <p className="opacity-60">
                      {item.variant_title ? `${item.variant_title} · ` : ""}Qty {item.quantity}
                    </p>
                  </div>
                  <p className="font-semibold tabular-nums">
                    {formatStorePrice(item.line_total_minor, item.currency)}
                  </p>
                </li>
              ))}
            </ul>

            <label className="mt-4 block">
              <span className="text-xs font-medium opacity-70">Discount code</span>
              <input
                type="text"
                placeholder="Enter promo code"
                value={discountCode}
                onChange={(e) => setDiscountCode(e.target.value.toUpperCase())}
                className="mt-1 w-full rounded-xl border border-black/15 px-3 py-2 text-xs uppercase"
              />
              <span className="mt-1 block text-[11px] opacity-55">
                Validated and applied server-side when placing your order.
              </span>
            </label>

            <div className="mt-4 space-y-2 border-t border-black/10 pt-4 text-sm">
              <div className="flex justify-between">
                <span className="opacity-65">Subtotal</span>
                <span className="tabular-nums">
                  {formatStorePrice(subtotalMinor.toString(), cart.currency)}
                </span>
              </div>
              {cart.has_physical_items ? (
                <div className="flex justify-between">
                  <span className="opacity-65">Shipping</span>
                  <span className="tabular-nums">
                    {formatStorePrice(shippingMinor.toString(), cart.currency)}
                  </span>
                </div>
              ) : null}
              {taxSettings.is_enabled && taxSettings.rate_bps > 0 ? (
                <div className="flex justify-between">
                  <span className="opacity-65">
                    {taxSettings.tax_label} ({(taxSettings.rate_bps / 100).toFixed(2)}%)
                    {taxSettings.prices_include_tax ? " incl." : ""}
                  </span>
                  <span className="tabular-nums">
                    {formatStorePrice(taxMinor.toString(), cart.currency)}
                  </span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-black/10 pt-2 text-base font-semibold">
                <span>Estimated total</span>
                <span className="tabular-nums">
                  {formatStorePrice(estimatedTotal.toString(), cart.currency)}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !paymentConfigured}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: primaryColor }}
            >
              <Lock className="h-4 w-4" />
              {submitting ? "Starting secure payment..." : "Checkout securely with Paystack"}
            </button>
          </div>
        </aside>
      </form>
    </div>
  );
}
