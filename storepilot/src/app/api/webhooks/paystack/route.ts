import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/config/env";
import { resolveMerchantPaystack } from "@/lib/payments/merchant-config";
import { verifyPaystackSignature } from "@/lib/payments/paystack";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Signed Paystack webhook endpoint.
 * Always validates HMAC-SHA512 x-paystack-signature over the exact raw request body.
 * Deduplicates events idempotently inside payment_webhook_events.
 */
export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }

  const rawBody = await req.text();
  const signature = req.headers.get("x-paystack-signature");

  let payload: {
    event?: string;
    data?: {
      id?: number | string;
      reference?: string;
      status?: string;
      amount?: number;
      fees?: number | null;
      currency?: string;
      channel?: string | null;
      paid_at?: string | null;
      transaction_reference?: string;
    };
  };

  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const eventType = String(payload.event ?? "unknown");
  const reference = String(payload.data?.reference ?? payload.data?.transaction_reference ?? "").trim();
  const eventId = String(payload.data?.id ?? "");
  const dedupeKey = crypto
    .createHash("sha256")
    .update(`paystack:${eventType}:${reference}:${eventId}`, "utf8")
    .digest("hex");

  const admin = createSupabaseAdminClient();

  // Resolve tenant via existing payment record (never trust unverified payload tenant_id)
  let tenantId: string | null = null;
  let orderId: string | null = null;
  let paymentId: string | null = null;
  let expectedAmountMinor = 0n;
  let expectedCurrency = "NGN";

  if (reference) {
    const { data: payment } = await admin
      .from("payments")
      .select("id, order_id, tenant_id, amount_minor, currency")
      .eq("provider_reference", reference)
      .maybeSingle();

    if (payment) {
      tenantId = String(payment.tenant_id);
      orderId = String(payment.order_id);
      paymentId = String(payment.id);
      expectedAmountMinor = BigInt(String(payment.amount_minor ?? 0));
      expectedCurrency = String(payment.currency ?? "NGN").toUpperCase();
    }
  }

  // Pick merchant secret key (or dedicated webhook secret if subaccount/platform mode)
  let signingSecret = process.env.PAYSTACK_WEBHOOK_SECRET?.trim() || process.env.PAYSTACK_SECRET_KEY?.trim() || "";
  if (tenantId) {
    const resolved = await resolveMerchantPaystack(tenantId);
    if (resolved) {
      signingSecret = resolved.secretKeyForWebhook;
    }
  }

  const signatureValid = signingSecret
    ? verifyPaystackSignature(rawBody, signature, signingSecret)
    : false;

  if (!signatureValid) {
    await admin
      .from("payment_webhook_events")
      .insert({
        provider: "paystack",
        dedupe_key: `${dedupeKey}:invalid:${crypto.randomBytes(3).toString("hex")}`,
        event_type: eventType,
        reference: reference || null,
        tenant_id: tenantId,
        signature_valid: false,
        processing_status: "failed",
        error_summary: "Invalid x-paystack-signature",
      });
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  // Deduplicate idempotently via unique dedupe_key constraint
  const { error: insertErr } = await admin.from("payment_webhook_events").insert({
    provider: "paystack",
    dedupe_key: dedupeKey,
    event_type: eventType,
    reference: reference || null,
    tenant_id: tenantId,
    signature_valid: true,
    processing_status: "received",
  });

  if (insertErr) {
    if (insertErr.code === "23505") {
      // Already processed/received
      return NextResponse.json({ ok: true, duplicate: true });
    }
    return NextResponse.json({ error: "Could not log webhook event" }, { status: 500 });
  }

  try {
    if (eventType === "charge.success" && orderId && reference && payload.data) {
      const amountMinor = BigInt(Math.round(Number(payload.data.amount ?? 0)));
      const currency = String(payload.data.currency ?? "NGN").toUpperCase();

      if (amountMinor !== expectedAmountMinor || currency !== expectedCurrency) {
        await admin
          .from("payment_webhook_events")
          .update({
            processing_status: "failed",
            error_summary: "Amount or currency mismatch",
            processed_at: new Date().toISOString(),
          })
          .eq("dedupe_key", dedupeKey);
        return NextResponse.json({ ok: true, mismatch: true });
      }

      await admin.rpc("commit_verified_order_payment", {
        p_order_id: orderId,
        p_provider_reference: reference,
        p_provider_transaction_id: eventId || null,
        p_amount_minor: Number(amountMinor),
        p_currency: currency,
        p_fees_minor:
          payload.data.fees !== null && payload.data.fees !== undefined
            ? Math.round(Number(payload.data.fees))
            : null,
        p_channel: payload.data.channel ?? null,
        p_paid_at: payload.data.paid_at ?? null,
        p_gateway_summary: "Verified via Paystack webhook",
      });
    } else if (eventType === "charge.failed" && orderId && paymentId) {
      await admin.rpc("release_order_reservation", {
        p_order_id: orderId,
        p_reason: "Paystack webhook reported charge.failed",
      });
      await admin.from("payments").update({ status: "failed" }).eq("id", paymentId);
      await admin
        .from("orders")
        .update({ payment_status: "failed", fulfilment_status: "cancelled" })
        .eq("id", orderId)
        .neq("payment_status", "paid");
    } else if (eventType === "refund.processed" || eventType === "refund.failed") {
      const refundRef = String(payload.data?.id ?? "");
      if (refundRef) {
        await admin
          .from("payment_refunds")
          .update({ status: eventType === "refund.processed" ? "processed" : "failed" })
          .eq("provider_refund_ref", refundRef);
      }
    }

    await admin
      .from("payment_webhook_events")
      .update({
        processing_status: "processed",
        processed_at: new Date().toISOString(),
      })
      .eq("dedupe_key", dedupeKey);

    return NextResponse.json({ ok: true });
  } catch {
    await admin
      .from("payment_webhook_events")
      .update({
        processing_status: "failed",
        error_summary: "Webhook handler execution failed",
        processed_at: new Date().toISOString(),
      })
      .eq("dedupe_key", dedupeKey);
    return NextResponse.json({ error: "Processing error" }, { status: 500 });
  }
}
