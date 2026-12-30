"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock3, XCircle } from "lucide-react";
import { buildStorefrontHref } from "@/components/storefront/storefront-shell";

interface CallbackClientProps {
  tenantKey: string;
  basePath: string;
  reference: string;
  orderNumber: string;
  lookupToken: string;
  primaryColor: string;
}

export function CallbackClient({
  tenantKey,
  basePath,
  reference,
  orderNumber,
  lookupToken,
  primaryColor,
}: CallbackClientProps) {
  const [state, setState] = useState<"verifying" | "paid" | "pending" | "failed">("verifying");
  const [message, setMessage] = useState("Verifying your payment directly with Paystack...");
  const [resolvedOrder, setResolvedOrder] = useState(orderNumber);

  useEffect(() => {
    if (!reference) {
      setState("failed");
      setMessage("Missing payment reference.");
      return;
    }

    fetch(`/api/storefront/${encodeURIComponent(tenantKey)}/payments/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reference }),
    })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as {
          verified?: boolean;
          status?: string;
          orderNumber?: string;
          error?: string;
        } | null;

        if (json?.orderNumber) setResolvedOrder(json.orderNumber);

        if (res.ok && json?.verified) {
          setState("paid");
          setMessage("Your payment has been verified and your order is confirmed.");
        } else if (res.ok && json?.status === "pending") {
          setState("pending");
          setMessage("Your payment is still processing. We will confirm it as soon as Paystack settles.");
        } else {
          setState("failed");
          setMessage(json?.error || "Payment could not be verified or was declined.");
        }
      })
      .catch(() => {
        setState("pending");
        setMessage("We could not reach the verification service. Check your order status shortly.");
      });
  }, [reference, tenantKey]);

  const orderHref =
    resolvedOrder && lookupToken
      ? buildStorefrontHref(
          basePath,
          `/orders?order=${encodeURIComponent(resolvedOrder)}&token=${encodeURIComponent(lookupToken)}`,
        )
      : buildStorefrontHref(basePath, "/orders");

  return (
    <div className="mx-auto max-w-xl px-5 py-16 text-center">
      <div className="rounded-2xl border border-black/10 bg-white p-8">
        {state === "verifying" || state === "pending" ? (
          <Clock3 className="mx-auto h-10 w-10 text-amber-600" />
        ) : state === "paid" ? (
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-700" />
        ) : (
          <XCircle className="mx-auto h-10 w-10 text-rose-600" />
        )}

        <h1 className="mt-4 text-2xl font-semibold tracking-tight">
          {state === "verifying"
            ? "Confirming payment..."
            : state === "paid"
              ? "Order confirmed"
              : state === "pending"
                ? "Payment processing"
                : "Payment not completed"}
        </h1>

        {resolvedOrder ? (
          <p className="mt-1 font-mono text-xs opacity-65">Order {resolvedOrder}</p>
        ) : null}

        <p className="mt-3 text-sm opacity-75">{message}</p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href={orderHref}
            className="rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
            style={{ backgroundColor: primaryColor }}
          >
            View order details
          </Link>
          <Link
            href={buildStorefrontHref(basePath, "/shop")}
            className="rounded-xl border border-black/15 px-5 py-2.5 text-sm font-medium"
          >
            Continue shopping
          </Link>
        </div>
      </div>
    </div>
  );
}
