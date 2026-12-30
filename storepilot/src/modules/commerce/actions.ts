"use server";

import { revalidatePath } from "next/cache";
import { isSupabaseConfigured } from "@/config/env";
import { computeRefundableRemainingMinor } from "@/lib/commerce/calculations";
import { resolveMerchantPaystack } from "@/lib/payments/merchant-config";
import { encryptSecretValue, isEncryptionConfigured } from "@/lib/security/envelope";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  discountCodeSchema,
  merchantPaystackSettingsSchema,
  orderUpdateSchema,
  parseMajorToMinorSafe,
  parsePercentToBpsSafe,
  refundRequestSchema,
  shippingMethodSchema,
  taxSettingsSchema,
} from "@/modules/commerce/schemas";
import type { ActionResult } from "@/types/auth";
import type { CurrencyCode } from "@/lib/money";
import type { TenantRole } from "@/types/database";

async function requireRole(
  tenantId: string,
  allowed: readonly TenantRole[],
): Promise<{ userId: string; role: TenantRole } | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("tenant_memberships")
    .select("role")
    .eq("tenant_id", tenantId)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (!data) return null;
  const role = data.role as TenantRole;
  return allowed.includes(role) ? { userId: user.id, role } : null;
}

export async function saveShippingMethodAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };

  const parsed = shippingMethodSchema.safeParse({
    tenantId: formData.get("tenantId"),
    id: formData.get("id") || undefined,
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    methodType: formData.get("methodType"),
    zoneCountryCodes: formData.get("zoneCountryCodes") ?? "",
    amountMajor: formData.get("amountMajor") ?? "0",
    currency: formData.get("currency") ?? "NGN",
    minOrderMajor: formData.get("minOrderMajor") ?? "0",
    estimatedDelivery: formData.get("estimatedDelivery") ?? "",
    isActive: formData.get("isActive") === "on",
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Check shipping method fields and try again.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const actor = await requireRole(parsed.data.tenantId, ["owner", "admin", "manager"]);
  if (!actor) return { ok: false, message: "Not authorized to manage shipping methods." };

  const amountMinor = parseMajorToMinorSafe(parsed.data.amountMajor);
  const minOrderMinor = parseMajorToMinorSafe(parsed.data.minOrderMajor);
  if (amountMinor === null || minOrderMinor === null) {
    return { ok: false, message: "Enter valid numeric amounts (up to 2 decimals)." };
  }

  const zones = parsed.data.zoneCountryCodes
    .split(",")
    .map((c) => c.trim().toUpperCase())
    .filter((c) => /^[A-Z]{2}$/.test(c));

  const supabase = await createSupabaseServerClient();
  const payload = {
    tenant_id: parsed.data.tenantId,
    name: parsed.data.name,
    description: parsed.data.description || null,
    method_type: parsed.data.methodType,
    zone_country_codes: zones,
    amount_minor: parsed.data.methodType === "flat_rate" ? amountMinor.toString() : "0",
    currency: parsed.data.currency,
    min_order_minor: minOrderMinor.toString(),
    estimated_delivery: parsed.data.estimatedDelivery || null,
    is_active: parsed.data.isActive,
  };

  const { error } = parsed.data.id
    ? await supabase
        .from("shipping_methods")
        .update(payload)
        .eq("id", parsed.data.id)
        .eq("tenant_id", parsed.data.tenantId)
    : await supabase.from("shipping_methods").insert(payload);

  if (error) return { ok: false, message: "Could not save shipping method." };

  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: parsed.data.tenantId,
    p_action: "shipping.method_saved",
    p_resource_type: "shipping_method",
    p_resource_id: parsed.data.id ?? null,
    p_after_json: { name: parsed.data.name, method_type: parsed.data.methodType },
  });

  revalidatePath("/dashboard/settings/commerce");
  return { ok: true, message: "Shipping method saved." };
}

export async function deleteShippingMethodAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const tenantId = String(formData.get("tenantId") ?? "");
  const id = String(formData.get("id") ?? "");
  if (!tenantId || !id) return { ok: false, message: "Missing shipping method identifier." };

  const actor = await requireRole(tenantId, ["owner", "admin", "manager"]);
  if (!actor) return { ok: false, message: "Not authorized." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("shipping_methods")
    .delete()
    .eq("id", id)
    .eq("tenant_id", tenantId);

  if (error) return { ok: false, message: "Could not delete shipping method." };
  revalidatePath("/dashboard/settings/commerce");
  return { ok: true, message: "Shipping method removed." };
}

export async function saveTaxSettingsAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };

  const parsed = taxSettingsSchema.safeParse({
    tenantId: formData.get("tenantId"),
    isEnabled: formData.get("isEnabled") === "on",
    taxLabel: formData.get("taxLabel") ?? "VAT",
    ratePercent: formData.get("ratePercent") ?? "0",
    pricesIncludeTax: formData.get("pricesIncludeTax") === "on",
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Check tax settings and try again.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const actor = await requireRole(parsed.data.tenantId, ["owner", "admin"]);
  if (!actor) return { ok: false, message: "Only owners and admins can configure tax settings." };

  const rateBps = parsePercentToBpsSafe(parsed.data.ratePercent);
  if (rateBps === null || rateBps > 5000) {
    return { ok: false, message: "Tax rate must be between 0% and 50%." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("tax_settings").upsert(
    {
      tenant_id: parsed.data.tenantId,
      is_enabled: parsed.data.isEnabled,
      tax_label: parsed.data.taxLabel,
      rate_bps: rateBps,
      prices_include_tax: parsed.data.pricesIncludeTax,
    },
    { onConflict: "tenant_id" },
  );

  if (error) return { ok: false, message: "Could not save tax settings." };

  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: parsed.data.tenantId,
    p_action: "tax.settings_updated",
    p_resource_type: "tax_settings",
    p_after_json: { is_enabled: parsed.data.isEnabled, rate_bps: rateBps },
  });

  revalidatePath("/dashboard/settings/commerce");
  return { ok: true, message: "Tax settings saved." };
}

export async function saveDiscountCodeAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };

  const parsed = discountCodeSchema.safeParse({
    tenantId: formData.get("tenantId"),
    id: formData.get("id") || undefined,
    code: formData.get("code"),
    discountType: formData.get("discountType"),
    valueInput: formData.get("valueInput"),
    currency: formData.get("currency") ?? "NGN",
    minPurchaseMajor: formData.get("minPurchaseMajor") ?? "0",
    maxUses: formData.get("maxUses") ?? "",
    startsAt: formData.get("startsAt") ?? "",
    expiresAt: formData.get("expiresAt") ?? "",
    isActive: formData.get("isActive") === "on",
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Check discount code fields and try again.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const actor = await requireRole(parsed.data.tenantId, ["owner", "admin", "manager"]);
  if (!actor) return { ok: false, message: "Not authorized to manage discount codes." };

  const valueAmount =
    parsed.data.discountType === "percentage"
      ? parsePercentToBpsSafe(parsed.data.valueInput)
      : parseMajorToMinorSafe(parsed.data.valueInput);
  if (valueAmount === null || BigInt(valueAmount) <= 0n) {
    return { ok: false, message: "Enter a valid positive discount value." };
  }

  const minPurchaseMinor = parseMajorToMinorSafe(parsed.data.minPurchaseMajor);
  if (minPurchaseMinor === null) {
    return { ok: false, message: "Enter a valid minimum purchase amount." };
  }

  const maxUses =
    parsed.data.maxUses && /^\d+$/.test(parsed.data.maxUses)
      ? Math.max(1, Number(parsed.data.maxUses))
      : null;

  const supabase = await createSupabaseServerClient();
  const payload = {
    tenant_id: parsed.data.tenantId,
    code: parsed.data.code,
    discount_type: parsed.data.discountType,
    value_amount: BigInt(valueAmount).toString(),
    currency: parsed.data.currency,
    min_purchase_minor: minPurchaseMinor.toString(),
    max_uses: maxUses,
    starts_at: parsed.data.startsAt ? new Date(parsed.data.startsAt).toISOString() : null,
    expires_at: parsed.data.expiresAt ? new Date(parsed.data.expiresAt).toISOString() : null,
    is_active: parsed.data.isActive,
  };

  const { error } = parsed.data.id
    ? await supabase
        .from("discount_codes")
        .update(payload)
        .eq("id", parsed.data.id)
        .eq("tenant_id", parsed.data.tenantId)
    : await supabase.from("discount_codes").insert(payload);

  if (error) {
    if (error.code === "23505") {
      return { ok: false, message: "That discount code already exists." };
    }
    return { ok: false, message: "Could not save discount code." };
  }

  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: parsed.data.tenantId,
    p_action: "discount.saved",
    p_resource_type: "discount_code",
    p_after_json: { code: parsed.data.code, discount_type: parsed.data.discountType },
  });

  revalidatePath("/dashboard/settings/commerce");
  return { ok: true, message: `Discount code ${parsed.data.code} saved.` };
}

export async function deleteDiscountCodeAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const tenantId = String(formData.get("tenantId") ?? "");
  const id = String(formData.get("id") ?? "");
  const actor = await requireRole(tenantId, ["owner", "admin", "manager"]);
  if (!actor) return { ok: false, message: "Not authorized." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("discount_codes")
    .delete()
    .eq("id", id)
    .eq("tenant_id", tenantId);

  if (error) return { ok: false, message: "Could not remove discount code." };
  revalidatePath("/dashboard/settings/commerce");
  return { ok: true, message: "Discount code removed." };
}

export async function saveMerchantPaystackSettingsAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };

  const parsed = merchantPaystackSettingsSchema.safeParse({
    tenantId: formData.get("tenantId"),
    mode: formData.get("mode"),
    publicKey: formData.get("publicKey") ?? "",
    secretKey: formData.get("secretKey") ?? "",
    subaccountCode: formData.get("subaccountCode") ?? "",
    platformFeePercent: formData.get("platformFeePercent") ?? "0",
    feeBearer: formData.get("feeBearer") === "account" ? "account" : "subaccount",
    isTestMode: formData.get("isTestMode") === "on",
    isEnabled: formData.get("isEnabled") === "on",
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Check payment configuration fields and try again.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const actor = await requireRole(parsed.data.tenantId, ["owner", "admin"]);
  if (!actor) return { ok: false, message: "Only owners and admins can configure payments." };

  const feeBps = parsePercentToBpsSafe(parsed.data.platformFeePercent);
  if (feeBps === null || feeBps > 5000) {
    return { ok: false, message: "Platform fee must be between 0% and 50%." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("merchant_payment_settings")
    .select("encrypted_secret_key, encryption_key_version")
    .eq("tenant_id", parsed.data.tenantId)
    .eq("provider", "paystack")
    .maybeSingle();

  let encryptedSecretKey = existing?.encrypted_secret_key ?? null;
  let encryptionKeyVersion = existing?.encryption_key_version ?? null;

  if (parsed.data.secretKey.trim()) {
    if (!isEncryptionConfigured()) {
      return {
        ok: false,
        message:
          "Server secret encryption key (SECRETS_ENCRYPTION_MASTER_KEY) is not configured yet. Configure it on the server before saving merchant secret keys.",
      };
    }
    const encrypted = encryptSecretValue(parsed.data.secretKey.trim());
    encryptedSecretKey = encrypted.ciphertext;
    encryptionKeyVersion = encrypted.keyVersion;
  }

  if (parsed.data.isEnabled && parsed.data.mode === "merchant_paystack" && !encryptedSecretKey) {
    return { ok: false, message: "Provide your Paystack secret key before enabling checkout." };
  }

  if (
    parsed.data.isEnabled &&
    parsed.data.mode === "paystack_subaccount" &&
    !parsed.data.subaccountCode.trim()
  ) {
    return { ok: false, message: "Provide a Paystack subaccount code before enabling checkout." };
  }

  const { error } = await supabase.from("merchant_payment_settings").upsert(
    {
      tenant_id: parsed.data.tenantId,
      provider: "paystack",
      mode: parsed.data.mode,
      public_key: parsed.data.publicKey || null,
      encrypted_secret_key:
        parsed.data.mode === "merchant_paystack" ? encryptedSecretKey : null,
      encryption_key_version:
        parsed.data.mode === "merchant_paystack" ? encryptionKeyVersion : null,
      subaccount_code:
        parsed.data.mode === "paystack_subaccount" ? parsed.data.subaccountCode || null : null,
      platform_fee_bps: parsed.data.mode === "paystack_subaccount" ? feeBps : 0,
      fee_bearer: parsed.data.feeBearer,
      is_test_mode: parsed.data.isTestMode,
      is_enabled: parsed.data.mode !== "unconfigured" && parsed.data.isEnabled,
    },
    { onConflict: "tenant_id,provider" },
  );

  if (error) return { ok: false, message: "Could not save payment settings." };

  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: parsed.data.tenantId,
    p_action: "payment.settings_updated",
    p_resource_type: "merchant_payment_settings",
    p_after_json: {
      mode: parsed.data.mode,
      is_test_mode: parsed.data.isTestMode,
      is_enabled: parsed.data.mode !== "unconfigured" && parsed.data.isEnabled,
    },
  });

  revalidatePath("/dashboard/settings/commerce");
  return { ok: true, message: "Payment integration settings saved." };
}

export async function updateOrderFulfilmentAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };

  const parsed = orderUpdateSchema.safeParse({
    tenantId: formData.get("tenantId"),
    orderId: formData.get("orderId"),
    fulfilmentStatus: formData.get("fulfilmentStatus"),
    trackingCarrier: formData.get("trackingCarrier") ?? "",
    trackingNumber: formData.get("trackingNumber") ?? "",
    trackingUrl: formData.get("trackingUrl") ?? "",
    internalNotes: formData.get("internalNotes") ?? "",
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Check order update fields and try again.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const actor = await requireRole(parsed.data.tenantId, ["owner", "admin", "manager"]);
  if (!actor) return { ok: false, message: "Not authorized to update orders." };

  const admin = createSupabaseAdminClient();
  const { data: order } = await admin
    .from("orders")
    .select("id, tenant_id, order_number, payment_status, fulfilment_status")
    .eq("id", parsed.data.orderId)
    .eq("tenant_id", parsed.data.tenantId)
    .maybeSingle();

  if (!order) return { ok: false, message: "Order not found." };

  // Release any active stock reservation if cancelling an unpaid order
  if (parsed.data.fulfilmentStatus === "cancelled" && order.payment_status !== "paid") {
    await admin.rpc("release_order_reservation", {
      p_order_id: order.id,
      p_reason: "Order cancelled by merchant",
    });
  }

  const { error } = await admin
    .from("orders")
    .update({
      fulfilment_status: parsed.data.fulfilmentStatus,
      tracking_carrier: parsed.data.trackingCarrier || null,
      tracking_number: parsed.data.trackingNumber || null,
      tracking_url: parsed.data.trackingUrl || null,
      internal_notes: parsed.data.internalNotes || null,
      cancelled_at:
        parsed.data.fulfilmentStatus === "cancelled" ? new Date().toISOString() : undefined,
    })
    .eq("id", order.id)
    .eq("tenant_id", parsed.data.tenantId);

  if (error) return { ok: false, message: "Could not update order." };

  await admin.from("order_events").insert({
    tenant_id: parsed.data.tenantId,
    order_id: order.id,
    event_type:
      parsed.data.fulfilmentStatus === "cancelled" ? "order.cancelled" : "order.fulfilment_updated",
    summary: `Fulfilment status updated to ${parsed.data.fulfilmentStatus.replace(/_/g, " ")}.`,
    actor_type: "merchant_user",
    actor_id: actor.userId,
    metadata_json: {
      previous_status: order.fulfilment_status,
      tracking_number: parsed.data.trackingNumber || null,
    },
  });

  await admin.from("audit_logs").insert({
    tenant_id: parsed.data.tenantId,
    actor_type: "merchant_user",
    actor_id: actor.userId,
    action: parsed.data.fulfilmentStatus === "cancelled" ? "order.cancelled" : "order.updated",
    resource_type: "order",
    resource_id: order.id,
    after_json: { fulfilment_status: parsed.data.fulfilmentStatus },
  });

  revalidatePath("/dashboard/orders");
  revalidatePath(`/dashboard/orders/${order.id}`);
  return { ok: true, message: "Order updated." };
}

export async function initiateOrderRefundAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };

  const parsed = refundRequestSchema.safeParse({
    tenantId: formData.get("tenantId"),
    orderId: formData.get("orderId"),
    amountMajor: formData.get("amountMajor"),
    reason: formData.get("reason") ?? "",
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Enter a valid refund amount.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const actor = await requireRole(parsed.data.tenantId, ["owner", "admin"]);
  if (!actor) return { ok: false, message: "Only owners and admins can issue refunds." };

  const refundMinor = parseMajorToMinorSafe(parsed.data.amountMajor);
  if (refundMinor === null || refundMinor <= 0n) {
    return { ok: false, message: "Refund amount must be greater than zero." };
  }

  const admin = createSupabaseAdminClient();
  const { data: order } = await admin
    .from("orders")
    .select("id, order_number, total_minor, refunded_minor, currency, payment_status")
    .eq("id", parsed.data.orderId)
    .eq("tenant_id", parsed.data.tenantId)
    .maybeSingle();

  if (!order) return { ok: false, message: "Order not found." };
  if (order.payment_status !== "paid" && order.payment_status !== "partially_refunded") {
    return { ok: false, message: "Only paid orders can be refunded." };
  }

  const remaining = computeRefundableRemainingMinor(
    BigInt(String(order.total_minor)),
    BigInt(String(order.refunded_minor)),
  );
  if (refundMinor > remaining) {
    return { ok: false, message: "Refund amount exceeds the remaining refundable balance." };
  }

  const { data: payment } = await admin
    .from("payments")
    .select("id, provider_reference, refunded_minor")
    .eq("tenant_id", parsed.data.tenantId)
    .eq("order_id", order.id)
    .eq("status", "paid")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!payment) {
    return { ok: false, message: "No verified paid transaction found for this order." };
  }

  const paystack = await resolveMerchantPaystack(parsed.data.tenantId);
  if (!paystack) {
    return {
      ok: false,
      message: "Paystack credentials are not currently configured for this store.",
    };
  }

  let refundResult;
  try {
    refundResult = await paystack.provider.createRefund({
      reference: String(payment.provider_reference),
      amountMinor: refundMinor,
      currency: String(order.currency).toUpperCase() as CurrencyCode,
      merchantNote: parsed.data.reason || `Refund for order ${order.order_number}`,
    });
  } catch {
    return {
      ok: false,
      message: "Paystack declined or could not process this refund request.",
    };
  }

  const newRefundedMinor = BigInt(String(order.refunded_minor)) + refundMinor;
  const isFullRefund = newRefundedMinor >= BigInt(String(order.total_minor));

  await admin.from("payment_refunds").insert({
    tenant_id: parsed.data.tenantId,
    order_id: order.id,
    payment_id: payment.id,
    provider_refund_ref: refundResult.refundReference,
    amount_minor: refundMinor.toString(),
    currency: String(order.currency).toUpperCase(),
    reason: parsed.data.reason || null,
    status: refundResult.status,
    initiated_by: actor.userId,
  });

  await admin
    .from("payments")
    .update({
      refunded_minor: (BigInt(String(payment.refunded_minor)) + refundMinor).toString(),
      status: isFullRefund ? "refunded" : "partially_refunded",
    })
    .eq("id", payment.id);

  await admin
    .from("orders")
    .update({
      refunded_minor: newRefundedMinor.toString(),
      payment_status: isFullRefund ? "refunded" : "partially_refunded",
    })
    .eq("id", order.id);

  if (isFullRefund) {
    await admin
      .from("digital_entitlements")
      .update({ revoked_at: new Date().toISOString() })
      .eq("order_id", order.id)
      .is("revoked_at", null);
  }

  await admin.from("order_events").insert({
    tenant_id: parsed.data.tenantId,
    order_id: order.id,
    event_type: "payment.refund_initiated",
    summary: `Refund initiated (${refundResult.refundReference}).`,
    actor_type: "merchant_user",
    actor_id: actor.userId,
    metadata_json: { amount_minor: refundMinor.toString(), status: refundResult.status },
  });

  await admin.from("audit_logs").insert({
    tenant_id: parsed.data.tenantId,
    actor_type: "merchant_user",
    actor_id: actor.userId,
    action: "payment.refund_initiated",
    resource_type: "order",
    resource_id: order.id,
    after_json: { refund_ref: refundResult.refundReference, amount_minor: refundMinor.toString() },
  });

  revalidatePath("/dashboard/orders");
  revalidatePath(`/dashboard/orders/${order.id}`);
  revalidatePath("/dashboard/payments");
  return {
    ok: true,
    message: isFullRefund ? "Full refund submitted." : "Partial refund submitted.",
  };
}
