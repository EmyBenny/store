import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/config/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Serves short-lived signed download URLs for digital products ONLY after verified payment.
 * Never exposes permanent public URLs for private digital product files.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }

  const { token } = await context.params;
  const cleanToken = token?.trim();
  if (!cleanToken || cleanToken.length < 16) {
    return NextResponse.json({ error: "Invalid download token." }, { status: 400 });
  }

  const tokenHash = crypto.createHash("sha256").update(cleanToken, "utf8").digest("hex");
  const admin = createSupabaseAdminClient();

  const { data: entitlement } = await admin
    .from("digital_entitlements")
    .select(
      "id, download_count, download_limit, expires_at, revoked_at, orders!inner(payment_status), digital_assets!inner(storage_path, file_name)",
    )
    .eq("access_token_hash", tokenHash)
    .maybeSingle();

  if (!entitlement) {
    return NextResponse.json({ error: "Download link not found." }, { status: 404 });
  }

  const ord = (Array.isArray(entitlement.orders) ? entitlement.orders[0] : entitlement.orders) as {
    payment_status?: string;
  } | null;
  if (ord?.payment_status !== "paid" && ord?.payment_status !== "partially_refunded") {
    return NextResponse.json({ error: "Order payment is not verified." }, { status: 403 });
  }

  if (entitlement.revoked_at) {
    return NextResponse.json({ error: "This download entitlement has been revoked." }, { status: 403 });
  }

  if (entitlement.expires_at && new Date(entitlement.expires_at) < new Date()) {
    return NextResponse.json({ error: "This download link has expired." }, { status: 410 });
  }

  const count = Number(entitlement.download_count ?? 0);
  const limit =
    entitlement.download_limit !== null && entitlement.download_limit !== undefined
      ? Number(entitlement.download_limit)
      : null;
  if (limit !== null && count >= limit) {
    return NextResponse.json({ error: "Download limit reached." }, { status: 403 });
  }

  const asset = (Array.isArray(entitlement.digital_assets)
    ? entitlement.digital_assets[0]
    : entitlement.digital_assets) as { storage_path?: string; file_name?: string } | null;

  if (!asset?.storage_path) {
    return NextResponse.json({ error: "Digital file unavailable." }, { status: 404 });
  }

  const { data: signed, error: signErr } = await admin.storage
    .from("store-private")
    .createSignedUrl(asset.storage_path, 60, { download: asset.file_name || true });

  if (signErr || !signed?.signedUrl) {
    return NextResponse.json({ error: "Could not generate download link." }, { status: 500 });
  }

  await admin
    .from("digital_entitlements")
    .update({ download_count: count + 1 })
    .eq("id", entitlement.id);

  return NextResponse.redirect(signed.signedUrl, { status: 302 });
}
