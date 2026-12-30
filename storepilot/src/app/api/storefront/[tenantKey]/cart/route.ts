import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { isSupabaseConfigured } from "@/config/env";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cartAddSchema, cartUpdateSchema } from "@/modules/commerce/schemas";
import {
  getCartCookieName,
  hashCartToken,
  loadValidatedCart,
  mergeGuestCartIntoUserCart,
  resolveStorefrontTenantByKey,
} from "@/modules/commerce/service";

function getClientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw).trim().toLowerCase();
  } catch {
    return "";
  }
}

async function getSessionContext(tenantKey: string) {
  const cookieStore = await cookies();
  const cookieName = getCartCookieName(tenantKey);
  const rawToken = cookieStore.get(cookieName)?.value ?? null;
  const sessionTokenHash = rawToken ? hashCartToken(rawToken) : null;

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

  return { cookieName, rawToken, sessionTokenHash, authUserId };
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ tenantKey: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Store backend is not configured." }, { status: 503 });
  }
  const { tenantKey } = await context.params;
  const decodedKey = safeDecode(tenantKey);
  const tenant = await resolveStorefrontTenantByKey(decodedKey);
  if (!tenant) {
    return NextResponse.json({ error: "Store not found." }, { status: 404 });
  }

  const session = await getSessionContext(decodedKey);
  if (session.authUserId && session.sessionTokenHash) {
    await mergeGuestCartIntoUserCart({
      tenantId: tenant.tenantId,
      storeId: tenant.storeId,
      currency: tenant.currency,
      sessionTokenHash: session.sessionTokenHash,
      authUserId: session.authUserId,
    });
  }

  const cart = await loadValidatedCart({
    tenantId: tenant.tenantId,
    currency: tenant.currency,
    sessionTokenHash: session.sessionTokenHash,
    authUserId: session.authUserId,
  });

  return NextResponse.json(cart);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ tenantKey: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Store backend is not configured." }, { status: 503 });
  }

  const rl = await checkRateLimit("cart_add", getClientIp(req), 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many cart updates. Please wait a moment." }, { status: 429 });
  }

  const { tenantKey } = await context.params;
  const decodedKey = safeDecode(tenantKey);
  const tenant = await resolveStorefrontTenantByKey(decodedKey);
  if (!tenant) {
    return NextResponse.json({ error: "Store not found." }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = cartAddSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid cart item details." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: product } = await admin
    .from("products")
    .select("id, product_type, status, is_visible, allow_negative_stock")
    .eq("tenant_id", tenant.tenantId)
    .eq("slug", parsed.data.productSlug.toLowerCase())
    .maybeSingle();

  if (!product || product.status !== "published" || !product.is_visible) {
    return NextResponse.json({ error: "Product is unavailable." }, { status: 404 });
  }

  let variantId: string | null = null;
  if (parsed.data.variantTitle) {
    const { data: variant } = await admin
      .from("product_variants")
      .select("id, is_active")
      .eq("tenant_id", tenant.tenantId)
      .eq("product_id", product.id)
      .eq("title", parsed.data.variantTitle)
      .maybeSingle();
    if (!variant || !variant.is_active) {
      return NextResponse.json({ error: "Selected product option is unavailable." }, { status: 400 });
    }
    variantId = String(variant.id);
  }

  if (product.product_type === "physical" && !product.allow_negative_stock) {
    const invQ = admin
      .from("inventory_items")
      .select("quantity_available, quantity_reserved")
      .eq("tenant_id", tenant.tenantId)
      .eq("product_id", product.id);
    const { data: invRows } = variantId
      ? await invQ.eq("variant_id", variantId)
      : await invQ.is("variant_id", null);
    const available = (invRows ?? []).reduce(
      (sum, r) =>
        sum + Math.max(0, Number(r.quantity_available ?? 0) - Number(r.quantity_reserved ?? 0)),
      0,
    );
    if (available < parsed.data.quantity) {
      return NextResponse.json(
        { error: available <= 0 ? "This item is out of stock." : `Only ${available} available in stock.` },
        { status: 409 },
      );
    }
  }

  const session = await getSessionContext(decodedKey);
  let newRawToken: string | null = null;
  let effectiveHash = session.sessionTokenHash;

  let cartId: string | null = null;
  if (session.authUserId) {
    const { data: existingUserCart } = await admin
      .from("carts")
      .select("id")
      .eq("tenant_id", tenant.tenantId)
      .eq("auth_user_id", session.authUserId)
      .maybeSingle();
    cartId = existingUserCart?.id ? String(existingUserCart.id) : null;
  }
  if (!cartId && effectiveHash) {
    const { data: existingGuestCart } = await admin
      .from("carts")
      .select("id")
      .eq("tenant_id", tenant.tenantId)
      .eq("session_token_hash", effectiveHash)
      .maybeSingle();
    cartId = existingGuestCart?.id ? String(existingGuestCart.id) : null;
  }

  if (!cartId) {
    if (!session.authUserId && !effectiveHash) {
      newRawToken = crypto.randomBytes(24).toString("base64url");
      effectiveHash = hashCartToken(newRawToken);
    }
    const { data: created, error: createErr } = await admin
      .from("carts")
      .insert({
        tenant_id: tenant.tenantId,
        store_id: tenant.storeId,
        session_token_hash: session.authUserId ? null : effectiveHash,
        auth_user_id: session.authUserId,
        currency: tenant.currency,
      })
      .select("id")
      .single();

    if (createErr || !created?.id) {
      return NextResponse.json({ error: "Could not create shopping cart." }, { status: 500 });
    }
    cartId = String(created.id);
  }

  const itemQ = admin
    .from("cart_items")
    .select("id, quantity")
    .eq("tenant_id", tenant.tenantId)
    .eq("cart_id", cartId)
    .eq("product_id", product.id);
  const { data: existingItem } = variantId
    ? await itemQ.eq("variant_id", variantId).maybeSingle()
    : await itemQ.is("variant_id", null).maybeSingle();

  if (existingItem?.id) {
    await admin
      .from("cart_items")
      .update({ quantity: Math.min(100, Number(existingItem.quantity) + parsed.data.quantity) })
      .eq("id", existingItem.id);
  } else {
    await admin.from("cart_items").insert({
      tenant_id: tenant.tenantId,
      cart_id: cartId,
      product_id: product.id,
      variant_id: variantId,
      quantity: parsed.data.quantity,
    });
  }

  const updated = await loadValidatedCart({
    tenantId: tenant.tenantId,
    currency: tenant.currency,
    sessionTokenHash: effectiveHash,
    authUserId: session.authUserId,
  });

  const res = NextResponse.json(updated);
  if (newRawToken) {
    res.cookies.set(session.cookieName, newRawToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 14,
    });
  }
  return res;
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ tenantKey: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Store backend is not configured." }, { status: 503 });
  }
  const { tenantKey } = await context.params;
  const decodedKey = safeDecode(tenantKey);
  const tenant = await resolveStorefrontTenantByKey(decodedKey);
  if (!tenant) {
    return NextResponse.json({ error: "Store not found." }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = cartUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid quantity update." }, { status: 400 });
  }

  const session = await getSessionContext(decodedKey);
  const cart = await loadValidatedCart({
    tenantId: tenant.tenantId,
    currency: tenant.currency,
    sessionTokenHash: session.sessionTokenHash,
    authUserId: session.authUserId,
  });

  if (!cart.cart_id) {
    return NextResponse.json({ error: "Cart not found." }, { status: 404 });
  }

  const admin = createSupabaseAdminClient();
  if (parsed.data.quantity === 0) {
    await admin
      .from("cart_items")
      .delete()
      .eq("id", parsed.data.cartItemId)
      .eq("cart_id", cart.cart_id)
      .eq("tenant_id", tenant.tenantId);
  } else {
    await admin
      .from("cart_items")
      .update({ quantity: parsed.data.quantity })
      .eq("id", parsed.data.cartItemId)
      .eq("cart_id", cart.cart_id)
      .eq("tenant_id", tenant.tenantId);
  }

  const updated = await loadValidatedCart({
    tenantId: tenant.tenantId,
    currency: tenant.currency,
    sessionTokenHash: session.sessionTokenHash,
    authUserId: session.authUserId,
  });
  return NextResponse.json(updated);
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ tenantKey: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Store backend is not configured." }, { status: 503 });
  }
  const { tenantKey } = await context.params;
  const decodedKey = safeDecode(tenantKey);
  const tenant = await resolveStorefrontTenantByKey(decodedKey);
  if (!tenant) {
    return NextResponse.json({ error: "Store not found." }, { status: 404 });
  }

  const session = await getSessionContext(decodedKey);
  const cart = await loadValidatedCart({
    tenantId: tenant.tenantId,
    currency: tenant.currency,
    sessionTokenHash: session.sessionTokenHash,
    authUserId: session.authUserId,
  });

  if (cart.cart_id) {
    const admin = createSupabaseAdminClient();
    await admin
      .from("cart_items")
      .delete()
      .eq("cart_id", cart.cart_id)
      .eq("tenant_id", tenant.tenantId);
  }

  return NextResponse.json({
    cart_id: cart.cart_id,
    currency: tenant.currency,
    items: [],
    subtotal_minor: "0",
    has_physical_items: false,
    item_count: 0,
  });
}
