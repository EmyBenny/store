import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/config/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hashLookupToken, resolveStorefrontTenantByKey } from "@/modules/commerce/service";

const linkSchema = z.object({
  orderNumber: z.string().trim().min(4).max(40),
  lookupToken: z.string().trim().min(10).max(200).optional(),
  entitlementId: z.string().uuid(),
});

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw).trim().toLowerCase();
  } catch {
    return "";
  }
}

/**
 * Rotates a fresh single-use download token for a verified paid digital entitlement
 * belonging to either the authenticated buyer OR a valid guest (orderNumber + lookupToken).
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ tenantKey: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }

  const { tenantKey } = await context.params;
  const tenant = await resolveStorefrontTenantByKey(safeDecode(tenantKey));
  if (!tenant) return NextResponse.json({ error: "Store not found." }, { status: 404 });

  const body = await req.json().catch(() => null);
  const parsed = linkSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  let authUserId: string | null = null;
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    authUserId = user?.id ?? null;
  } catch {
    authUserId = null;
  }

  const admin = createSupabaseAdminClient();
  const { data: order } = await admin
    .from("orders")
    .select("id, tenant_id, auth_user_id, lookup_token_hash, payment_status")
    .eq("tenant_id", tenant.tenantId)
    .ilike("order_number", parsed.data.orderNumber)
    .maybeSingle();

  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  const isAuthOwner = Boolean(authUserId && order.auth_user_id === authUserId);
  const isGuestOwner = Boolean(
    parsed.data.lookupToken &&
      hashLookupToken(parsed.data.lookupToken) === String(order.lookup_token_hash),
  );

  if (!isAuthOwner && !isGuestOwner) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 403 });
  }

  if (order.payment_status !== "paid" && order.payment_status !== "partially_refunded") {
    return NextResponse.json({ error: "Digital files unlock only after verified payment." }, { status: 403 });
  }

  const { data: ent } = await admin
    .from("digital_entitlements")
    .select("id, revoked_at, expires_at, download_count, download_limit")
    .eq("id", parsed.data.entitlementId)
    .eq("order_id", order.id)
    .eq("tenant_id", tenant.tenantId)
    .maybeSingle();

  if (!ent) return NextResponse.json({ error: "File entitlement not found." }, { status: 404 });
  if (ent.revoked_at) return NextResponse.json({ error: "Entitlement revoked." }, { status: 403 });
  if (ent.expires_at && new Date(ent.expires_at) < new Date()) {
    return NextResponse.json({ error: "Download link expired." }, { status: 410 });
  }
  if (ent.download_limit !== null && Number(ent.download_count) >= Number(ent.download_limit)) {
    return NextResponse.json({ error: "Download limit reached." }, { status: 403 });
  }

  const rawToken = crypto.randomBytes(24).toString("base64url");
  const tokenHash = crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");

  await admin
    .from("digital_entitlements")
    .update({ access_token_hash: tokenHash })
    .eq("id", ent.id);

  return NextResponse.json({ downloadUrl: `/api/digital/${encodeURIComponent(rawToken)}` });
}
