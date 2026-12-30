import "server-only";
import crypto from "node:crypto";
import { isSupabaseConfigured } from "@/config/env";
import { computeSubtotalMinor } from "@/lib/commerce/calculations";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  CartItemView,
  CartView,
  CustomerDirectoryItem,
  DiscountCodeRecord,
  MerchantPaymentMode,
  MerchantPaymentSettingsView,
  OrderEventRecord,
  OrderFulfilmentStatus,
  OrderItemSnapshot,
  OrderPaymentStatus,
  OrderRecord,
  PaymentRecord,
  ShippingMethodRecord,
  TaxSettingsRecord,
} from "@/types/commerce";

export interface ResolvedStorefrontTenant {
  tenantId: string;
  storeId: string;
  storeName: string;
  businessName: string;
  currency: string;
  availability: "live" | "paused" | "draft";
}

export function hashCartToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function hashLookupToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken.trim(), "utf8").digest("hex");
}

export function getCartCookieName(tenantKey: string): string {
  const hash = crypto
    .createHash("sha256")
    .update(tenantKey.trim().toLowerCase(), "utf8")
    .digest("hex")
    .slice(0, 12);
  return `sp_cart_${hash}`;
}

export function escapeCsvCell(raw: string | number | null | undefined): string {
  const s = String(raw ?? "");
  // Prevent CSV formula injection in spreadsheet tools
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Resolves a tenant & store strictly from server-side DB records by subdomain or custom hostname.
 * Never trusts tenant_id supplied by a browser.
 */
export async function resolveStorefrontTenantByKey(
  tenantKey: string,
): Promise<ResolvedStorefrontTenant | null> {
  if (!isSupabaseConfigured()) return null;
  const clean = tenantKey.trim().toLowerCase();
  if (!clean) return null;

  const admin = createSupabaseAdminClient();

  // Match by store subdomain first, then active custom domain hostname
  const { data: storeBySub } = await admin
    .from("stores")
    .select(
      "id, tenant_id, name, default_currency, is_live, tenants!inner(business_name, lifecycle_status), storefront_configs(publication_status)",
    )
    .eq("subdomain", clean)
    .maybeSingle();

  let row: Record<string, unknown> | null = storeBySub as Record<string, unknown> | null;

  if (!row) {
    const { data: dom } = await admin
      .from("domains")
      .select(
        "stores!inner(id, tenant_id, name, default_currency, is_live, tenants!inner(business_name, lifecycle_status), storefront_configs(publication_status))",
      )
      .eq("hostname", clean)
      .eq("status", "active")
      .maybeSingle();

    if (dom && (dom as Record<string, unknown>).stores) {
      row = (dom as Record<string, unknown>).stores as Record<string, unknown>;
    }
  }

  if (!row) return null;

  const tenantInfo = Array.isArray(row.tenants)
    ? (row.tenants[0] as Record<string, unknown> | undefined)
    : (row.tenants as Record<string, unknown> | undefined);
  const sfRaw = row.storefront_configs;
  const sf = Array.isArray(sfRaw)
    ? (sfRaw[0] as Record<string, unknown> | undefined)
    : (sfRaw as Record<string, unknown> | undefined);

  const lifecycle = String(tenantInfo?.lifecycle_status ?? "active");
  if (lifecycle === "closed" || lifecycle === "eligible_for_release") {
    return null;
  }

  const pubStatus = String(sf?.publication_status ?? (row.is_live ? "published" : "draft"));
  const availability: "live" | "paused" | "draft" =
    lifecycle === "suspended" || lifecycle === "subdomain_reserved" || pubStatus === "paused"
      ? "paused"
      : pubStatus === "published" && Boolean(row.is_live)
        ? "live"
        : "draft";

  return {
    tenantId: String(row.tenant_id),
    storeId: String(row.id),
    storeName: String(row.name),
    businessName: String(tenantInfo?.business_name ?? row.name),
    currency: String(row.default_currency ?? "NGN").toUpperCase(),
    availability,
  };
}

/**
 * Loads or creates a tenant-scoped cart and revalidates every line item against current DB price,
 * publication status, variant state, and physical stock availability.
 */
export async function loadValidatedCart(params: {
  tenantId: string;
  currency: string;
  sessionTokenHash: string | null;
  authUserId: string | null;
}): Promise<CartView> {
  if (!isSupabaseConfigured() || (!params.sessionTokenHash && !params.authUserId)) {
    return {
      cart_id: null,
      currency: params.currency,
      items: [],
      subtotal_minor: "0",
      has_physical_items: false,
      item_count: 0,
    };
  }

  const admin = createSupabaseAdminClient();

  let cartId: string | null = null;
  if (params.authUserId) {
    const { data } = await admin
      .from("carts")
      .select("id")
      .eq("tenant_id", params.tenantId)
      .eq("auth_user_id", params.authUserId)
      .maybeSingle();
    cartId = data?.id ? String(data.id) : null;
  }

  if (!cartId && params.sessionTokenHash) {
    const { data } = await admin
      .from("carts")
      .select("id")
      .eq("tenant_id", params.tenantId)
      .eq("session_token_hash", params.sessionTokenHash)
      .maybeSingle();
    cartId = data?.id ? String(data.id) : null;
  }

  if (!cartId) {
    return {
      cart_id: null,
      currency: params.currency,
      items: [],
      subtotal_minor: "0",
      has_physical_items: false,
      item_count: 0,
    };
  }

  const { data: rawItems } = await admin
    .from("cart_items")
    .select(
      "id, product_id, variant_id, quantity, products!inner(id, slug, name, product_type, price_minor, sale_price_minor, currency, status, is_visible, allow_negative_stock, product_images(storage_path, is_primary, sort_order))",
    )
    .eq("tenant_id", params.tenantId)
    .eq("cart_id", cartId)
    .order("created_at", { ascending: true });

  const items: CartItemView[] = [];
  const pricedLines: Array<{ unitPriceMinor: bigint; quantity: number }> = [];
  let hasPhysical = false;
  let totalCount = 0;

  for (const raw of rawItems ?? []) {
    const row = raw as Record<string, unknown>;
    const prod = (Array.isArray(row.products) ? row.products[0] : row.products) as Record<
      string,
      unknown
    > | null;
    if (!prod || prod.status !== "published" || !prod.is_visible) {
      continue;
    }

    const productId = String(row.product_id);
    const variantId = row.variant_id ? String(row.variant_id) : null;
    const productType = (prod.product_type === "digital" ? "digital" : "physical") as
      | "physical"
      | "digital";
    let unitPriceMinor =
      prod.sale_price_minor !== null &&
      prod.sale_price_minor !== undefined &&
      BigInt(String(prod.sale_price_minor)) < BigInt(String(prod.price_minor ?? 0))
        ? BigInt(String(prod.sale_price_minor))
        : BigInt(String(prod.price_minor ?? 0));

    let variantTitle: string | null = null;
    let variantImagePath: string | null = null;
    let variantActive = true;

    if (variantId) {
      const { data: v } = await admin
        .from("product_variants")
        .select("title, price_minor, sale_price_minor, is_active, image_id")
        .eq("tenant_id", params.tenantId)
        .eq("id", variantId)
        .maybeSingle();

      if (!v || !v.is_active) {
        variantActive = false;
      } else {
        variantTitle = String(v.title);
        if (v.price_minor !== null && v.price_minor !== undefined) {
          const vp = BigInt(String(v.price_minor));
          const vs =
            v.sale_price_minor !== null && v.sale_price_minor !== undefined
              ? BigInt(String(v.sale_price_minor))
              : null;
          unitPriceMinor = vs !== null && vs < vp ? vs : vp;
        }
        if (v.image_id) {
          const { data: vImg } = await admin
            .from("product_images")
            .select("storage_path")
            .eq("tenant_id", params.tenantId)
            .eq("id", v.image_id)
            .maybeSingle();
          if (vImg?.storage_path) variantImagePath = String(vImg.storage_path);
        }
      }
    }

    if (!variantActive) continue;

    let maxAvailable: number | null = null;
    let available = true;
    if (productType === "physical") {
      hasPhysical = true;
      const invQuery = admin
        .from("inventory_items")
        .select("quantity_available, quantity_reserved")
        .eq("tenant_id", params.tenantId)
        .eq("product_id", productId);
      const { data: invRows } = variantId
        ? await invQuery.eq("variant_id", variantId)
        : await invQuery.is("variant_id", null);

      const freeTotal = (invRows ?? []).reduce(
        (sum, r) =>
          sum + Math.max(0, Number(r.quantity_available ?? 0) - Number(r.quantity_reserved ?? 0)),
        0,
      );
      if (!prod.allow_negative_stock) {
        maxAvailable = freeTotal;
        if (freeTotal < Number(row.quantity)) {
          available = freeTotal > 0;
        }
      }
    }

    const images = Array.isArray(prod.product_images)
      ? (prod.product_images as Array<Record<string, unknown>>)
      : [];
    const primaryImg =
      images.find((i) => Boolean(i.is_primary)) ??
      images.sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))[0];

    const qty = Number(row.quantity);
    const lineTotal = unitPriceMinor * BigInt(qty);
    pricedLines.push({ unitPriceMinor, quantity: qty });
    totalCount += qty;

    items.push({
      id: String(row.id),
      product_id: productId,
      variant_id: variantId,
      product_slug: String(prod.slug),
      product_name: String(prod.name),
      variant_title: variantTitle,
      product_type: productType,
      image_path: variantImagePath ?? (primaryImg?.storage_path ? String(primaryImg.storage_path) : null),
      unit_price_minor: unitPriceMinor.toString(),
      currency: String(prod.currency ?? params.currency).toUpperCase(),
      quantity: qty,
      line_total_minor: lineTotal.toString(),
      max_available: maxAvailable,
      available,
    });
  }

  return {
    cart_id: cartId,
    currency: params.currency,
    items,
    subtotal_minor: computeSubtotalMinor(pricedLines).toString(),
    has_physical_items: hasPhysical,
    item_count: totalCount,
  };
}

/**
 * Safely merges a guest cart into an authenticated customer cart within the SAME tenant.
 */
export async function mergeGuestCartIntoUserCart(params: {
  tenantId: string;
  storeId: string;
  currency: string;
  sessionTokenHash: string;
  authUserId: string;
}): Promise<void> {
  const admin = createSupabaseAdminClient();
  const { data: guestCart } = await admin
    .from("carts")
    .select("id")
    .eq("tenant_id", params.tenantId)
    .eq("session_token_hash", params.sessionTokenHash)
    .maybeSingle();

  if (!guestCart?.id) return;

  let { data: userCart } = await admin
    .from("carts")
    .select("id")
    .eq("tenant_id", params.tenantId)
    .eq("auth_user_id", params.authUserId)
    .maybeSingle();

  if (!userCart?.id) {
    const { data: created } = await admin
      .from("carts")
      .insert({
        tenant_id: params.tenantId,
        store_id: params.storeId,
        auth_user_id: params.authUserId,
        currency: params.currency,
      })
      .select("id")
      .single();
    userCart = created;
  }

  if (!userCart?.id || userCart.id === guestCart.id) return;

  const { data: guestItems } = await admin
    .from("cart_items")
    .select("product_id, variant_id, quantity")
    .eq("tenant_id", params.tenantId)
    .eq("cart_id", guestCart.id);

  for (const gi of guestItems ?? []) {
    const existingQuery = admin
      .from("cart_items")
      .select("id, quantity")
      .eq("tenant_id", params.tenantId)
      .eq("cart_id", userCart.id)
      .eq("product_id", gi.product_id);
    const { data: existing } = gi.variant_id
      ? await existingQuery.eq("variant_id", gi.variant_id).maybeSingle()
      : await existingQuery.is("variant_id", null).maybeSingle();

    if (existing?.id) {
      await admin
        .from("cart_items")
        .update({ quantity: Math.min(100, Number(existing.quantity) + Number(gi.quantity)) })
        .eq("id", existing.id);
    } else {
      await admin.from("cart_items").insert({
        tenant_id: params.tenantId,
        cart_id: userCart.id,
        product_id: gi.product_id,
        variant_id: gi.variant_id,
        quantity: gi.quantity,
      });
    }
  }

  await admin.from("carts").delete().eq("id", guestCart.id);
}

export async function getPublicCheckoutConfig(tenantId: string): Promise<{
  paymentConfigured: boolean;
  shippingMethods: ShippingMethodRecord[];
  taxSettings: TaxSettingsRecord;
}> {
  if (!isSupabaseConfigured()) {
    return {
      paymentConfigured: false,
      shippingMethods: [],
      taxSettings: {
        tenant_id: tenantId,
        is_enabled: false,
        tax_label: "VAT",
        rate_bps: 0,
        prices_include_tax: false,
      },
    };
  }

  const admin = createSupabaseAdminClient();
  const [{ data: pay }, { data: ships }, { data: tax }] = await Promise.all([
    admin
      .from("merchant_payment_settings")
      .select("mode, is_enabled")
      .eq("tenant_id", tenantId)
      .eq("provider", "paystack")
      .maybeSingle(),
    admin
      .from("shipping_methods")
      .select(
        "id, tenant_id, name, description, method_type, zone_country_codes, amount_minor, currency, min_order_minor, estimated_delivery, is_active, sort_order",
      )
      .eq("tenant_id", tenantId)
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    admin
      .from("tax_settings")
      .select("tenant_id, is_enabled, tax_label, rate_bps, prices_include_tax")
      .eq("tenant_id", tenantId)
      .maybeSingle(),
  ]);

  return {
    paymentConfigured: Boolean(pay?.is_enabled && pay.mode !== "unconfigured"),
    shippingMethods: (ships ?? []).map((s) => ({
      id: String(s.id),
      tenant_id: String(s.tenant_id),
      name: String(s.name),
      description: s.description ? String(s.description) : null,
      method_type: s.method_type as ShippingMethodRecord["method_type"],
      zone_country_codes: Array.isArray(s.zone_country_codes) ? s.zone_country_codes.map(String) : [],
      amount_minor: String(s.amount_minor ?? "0"),
      currency: String(s.currency ?? "NGN"),
      min_order_minor: String(s.min_order_minor ?? "0"),
      estimated_delivery: s.estimated_delivery ? String(s.estimated_delivery) : null,
      is_active: Boolean(s.is_active),
      sort_order: Number(s.sort_order ?? 0),
    })),
    taxSettings: tax
      ? {
          tenant_id: String(tax.tenant_id),
          is_enabled: Boolean(tax.is_enabled),
          tax_label: String(tax.tax_label ?? "VAT"),
          rate_bps: Number(tax.rate_bps ?? 0),
          prices_include_tax: Boolean(tax.prices_include_tax),
        }
      : {
          tenant_id: tenantId,
          is_enabled: false,
          tax_label: "VAT",
          rate_bps: 0,
          prices_include_tax: false,
        },
  };
}

// ============================================================================
// Authenticated Merchant Dashboard Queries (Strictly RLS-scoped!)
// ============================================================================

export async function getTenantOrders(
  tenantId: string,
  filters?: {
    search?: string;
    paymentStatus?: string;
    fulfilmentStatus?: string;
    fromDate?: string;
    toDate?: string;
  },
): Promise<{ data: OrderRecord[]; error: string | null }> {
  if (!isSupabaseConfigured()) return { data: [], error: null };

  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("orders")
    .select(
      "id, tenant_id, order_number, customer_email, customer_first_name, customer_last_name, customer_phone, shipping_address_json, delivery_instructions, shipping_method_name, discount_code, currency, subtotal_minor, discount_minor, shipping_minor, tax_minor, total_minor, refunded_minor, payment_status, fulfilment_status, tracking_carrier, tracking_number, tracking_url, internal_notes, paid_at, created_at, updated_at",
    )
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: false })
    .limit(200);

  if (filters?.paymentStatus && filters.paymentStatus !== "all") {
    query = query.eq("payment_status", filters.paymentStatus);
  }
  if (filters?.fulfilmentStatus && filters.fulfilmentStatus !== "all") {
    query = query.eq("fulfilment_status", filters.fulfilmentStatus);
  }
  if (filters?.fromDate) {
    query = query.gte("created_at", `${filters.fromDate}T00:00:00.000Z`);
  }
  if (filters?.toDate) {
    query = query.lte("created_at", `${filters.toDate}T23:59:59.999Z`);
  }

  const { data, error } = await query;
  if (error) {
    return { data: [], error: "Could not load orders right now." };
  }

  let orders = (data ?? []).map(normalizeOrderRow);
  const q = filters?.search?.trim().toLowerCase();
  if (q) {
    orders = orders.filter(
      (o) =>
        o.order_number.toLowerCase().includes(q) ||
        o.customer_email.toLowerCase().includes(q) ||
        `${o.customer_first_name} ${o.customer_last_name}`.toLowerCase().includes(q),
    );
  }

  return { data: orders, error: null };
}

function normalizeOrderRow(row: Record<string, unknown>): OrderRecord {
  return {
    id: String(row.id),
    tenant_id: String(row.tenant_id),
    order_number: String(row.order_number),
    customer_email: String(row.customer_email),
    customer_first_name: String(row.customer_first_name),
    customer_last_name: String(row.customer_last_name),
    customer_phone: String(row.customer_phone ?? ""),
    shipping_address_json: (row.shipping_address_json ?? {}) as Record<string, string>,
    delivery_instructions: row.delivery_instructions ? String(row.delivery_instructions) : null,
    shipping_method_name: String(row.shipping_method_name ?? "Standard"),
    discount_code: row.discount_code ? String(row.discount_code) : null,
    currency: String(row.currency ?? "NGN"),
    subtotal_minor: String(row.subtotal_minor ?? "0"),
    discount_minor: String(row.discount_minor ?? "0"),
    shipping_minor: String(row.shipping_minor ?? "0"),
    tax_minor: String(row.tax_minor ?? "0"),
    total_minor: String(row.total_minor ?? "0"),
    refunded_minor: String(row.refunded_minor ?? "0"),
    payment_status: row.payment_status as OrderPaymentStatus,
    fulfilment_status: row.fulfilment_status as OrderFulfilmentStatus,
    tracking_carrier: row.tracking_carrier ? String(row.tracking_carrier) : null,
    tracking_number: row.tracking_number ? String(row.tracking_number) : null,
    tracking_url: row.tracking_url ? String(row.tracking_url) : null,
    internal_notes: row.internal_notes ? String(row.internal_notes) : null,
    paid_at: row.paid_at ? String(row.paid_at) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export async function getTenantOrderDetail(
  tenantId: string,
  orderId: string,
): Promise<{
  order: OrderRecord | null;
  items: OrderItemSnapshot[];
  payments: PaymentRecord[];
  refunds: Array<{
    id: string;
    provider_refund_ref: string;
    amount_minor: string;
    currency: string;
    reason: string | null;
    status: string;
    created_at: string;
  }>;
  events: OrderEventRecord[];
  error: string | null;
}> {
  if (!isSupabaseConfigured()) {
    return { order: null, items: [], payments: [], refunds: [], events: [], error: null };
  }

  const supabase = await createSupabaseServerClient();
  const [{ data: orderRow, error }, { data: items }, { data: payments }, { data: refunds }, { data: events }] =
    await Promise.all([
      supabase
        .from("orders")
        .select(
          "id, tenant_id, order_number, customer_email, customer_first_name, customer_last_name, customer_phone, shipping_address_json, delivery_instructions, shipping_method_name, discount_code, currency, subtotal_minor, discount_minor, shipping_minor, tax_minor, total_minor, refunded_minor, payment_status, fulfilment_status, tracking_carrier, tracking_number, tracking_url, internal_notes, paid_at, created_at, updated_at",
        )
        .eq("tenant_id", tenantId)
        .eq("id", orderId)
        .maybeSingle(),
      supabase
        .from("order_items")
        .select(
          "id, product_id, variant_id, product_type, product_name_snapshot, variant_title_snapshot, sku_snapshot, image_path_snapshot, unit_price_minor, quantity, line_total_minor",
        )
        .eq("tenant_id", tenantId)
        .eq("order_id", orderId),
      supabase
        .from("payments")
        .select(
          "id, order_id, provider, provider_reference, provider_transaction_id, amount_minor, fees_minor, refunded_minor, currency, status, channel, gateway_summary, paid_at, verified_at, created_at",
        )
        .eq("tenant_id", tenantId)
        .eq("order_id", orderId)
        .order("created_at", { ascending: false }),
      supabase
        .from("payment_refunds")
        .select("id, provider_refund_ref, amount_minor, currency, reason, status, created_at")
        .eq("tenant_id", tenantId)
        .eq("order_id", orderId)
        .order("created_at", { ascending: false }),
      supabase
        .from("order_events")
        .select("id, event_type, summary, actor_type, created_at")
        .eq("tenant_id", tenantId)
        .eq("order_id", orderId)
        .order("created_at", { ascending: false }),
    ]);

  if (error || !orderRow) {
    return {
      order: null,
      items: [],
      payments: [],
      refunds: [],
      events: [],
      error: error ? "Could not load order details." : null,
    };
  }

  return {
    order: normalizeOrderRow(orderRow as Record<string, unknown>),
    items: (items ?? []).map((i) => ({
      id: String(i.id),
      product_id: i.product_id ? String(i.product_id) : null,
      variant_id: i.variant_id ? String(i.variant_id) : null,
      product_type: i.product_type === "digital" ? "digital" : "physical",
      product_name_snapshot: String(i.product_name_snapshot),
      variant_title_snapshot: i.variant_title_snapshot ? String(i.variant_title_snapshot) : null,
      sku_snapshot: i.sku_snapshot ? String(i.sku_snapshot) : null,
      image_path_snapshot: i.image_path_snapshot ? String(i.image_path_snapshot) : null,
      unit_price_minor: String(i.unit_price_minor ?? "0"),
      quantity: Number(i.quantity ?? 1),
      line_total_minor: String(i.line_total_minor ?? "0"),
    })),
    payments: (payments ?? []).map((p) => ({
      id: String(p.id),
      order_id: String(p.order_id),
      provider: String(p.provider),
      provider_reference: String(p.provider_reference),
      provider_transaction_id: p.provider_transaction_id ? String(p.provider_transaction_id) : null,
      amount_minor: String(p.amount_minor ?? "0"),
      fees_minor: p.fees_minor !== null && p.fees_minor !== undefined ? String(p.fees_minor) : null,
      refunded_minor: String(p.refunded_minor ?? "0"),
      currency: String(p.currency ?? "NGN"),
      status: p.status as OrderPaymentStatus,
      channel: p.channel ? String(p.channel) : null,
      gateway_summary: p.gateway_summary ? String(p.gateway_summary) : null,
      paid_at: p.paid_at ? String(p.paid_at) : null,
      verified_at: p.verified_at ? String(p.verified_at) : null,
      created_at: String(p.created_at),
    })),
    refunds: (refunds ?? []).map((r) => ({
      id: String(r.id),
      provider_refund_ref: String(r.provider_refund_ref),
      amount_minor: String(r.amount_minor ?? "0"),
      currency: String(r.currency ?? "NGN"),
      reason: r.reason ? String(r.reason) : null,
      status: String(r.status),
      created_at: String(r.created_at),
    })),
    events: (events ?? []).map((e) => ({
      id: String(e.id),
      event_type: String(e.event_type),
      summary: String(e.summary),
      actor_type: String(e.actor_type),
      created_at: String(e.created_at),
    })),
    error: null,
  };
}

export async function getTenantPaymentsOverview(tenantId: string): Promise<{
  payments: Array<PaymentRecord & { order_number: string | null }>;
  refunds: Array<{
    id: string;
    order_id: string;
    provider_refund_ref: string;
    amount_minor: string;
    currency: string;
    reason: string | null;
    status: string;
    created_at: string;
  }>;
  error: string | null;
}> {
  if (!isSupabaseConfigured()) return { payments: [], refunds: [], error: null };

  const supabase = await createSupabaseServerClient();
  const [{ data: payments, error }, { data: refunds }] = await Promise.all([
    supabase
      .from("payments")
      .select(
        "id, order_id, provider, provider_reference, provider_transaction_id, amount_minor, fees_minor, refunded_minor, currency, status, channel, gateway_summary, paid_at, verified_at, created_at, orders(order_number)",
      )
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("payment_refunds")
      .select("id, order_id, provider_refund_ref, amount_minor, currency, reason, status, created_at")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  if (error) return { payments: [], refunds: [], error: "Could not load payment records." };

  return {
    payments: (payments ?? []).map((row) => {
      const ord = Array.isArray(row.orders) ? row.orders[0] : row.orders;
      return {
        id: String(row.id),
        order_id: String(row.order_id),
        order_number: (ord as { order_number?: string } | null)?.order_number ?? null,
        provider: String(row.provider),
        provider_reference: String(row.provider_reference),
        provider_transaction_id: row.provider_transaction_id
          ? String(row.provider_transaction_id)
          : null,
        amount_minor: String(row.amount_minor ?? "0"),
        fees_minor:
          row.fees_minor !== null && row.fees_minor !== undefined ? String(row.fees_minor) : null,
        refunded_minor: String(row.refunded_minor ?? "0"),
        currency: String(row.currency ?? "NGN"),
        status: row.status as OrderPaymentStatus,
        channel: row.channel ? String(row.channel) : null,
        gateway_summary: row.gateway_summary ? String(row.gateway_summary) : null,
        paid_at: row.paid_at ? String(row.paid_at) : null,
        verified_at: row.verified_at ? String(row.verified_at) : null,
        created_at: String(row.created_at),
      };
    }),
    refunds: (refunds ?? []).map((r) => ({
      id: String(r.id),
      order_id: String(r.order_id),
      provider_refund_ref: String(r.provider_refund_ref),
      amount_minor: String(r.amount_minor ?? "0"),
      currency: String(r.currency ?? "NGN"),
      reason: r.reason ? String(r.reason) : null,
      status: String(r.status),
      created_at: String(r.created_at),
    })),
    error: null,
  };
}

export async function getTenantCustomersDirectory(
  tenantId: string,
  baseCurrency: string,
): Promise<{ data: CustomerDirectoryItem[]; error: string | null }> {
  if (!isSupabaseConfigured()) return { data: [], error: null };

  const supabase = await createSupabaseServerClient();
  const [{ data: customers, error }, { data: orders }] = await Promise.all([
    supabase
      .from("customers")
      .select("id, email, first_name, last_name, phone, created_at")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(300),
    supabase
      .from("orders")
      .select("customer_id, total_minor, refunded_minor, payment_status, currency")
      .eq("tenant_id", tenantId),
  ]);

  if (error) return { data: [], error: "Could not load customers." };

  const stats = new Map<string, { count: number; spent: bigint; currency: string }>();
  for (const o of orders ?? []) {
    if (!o.customer_id) continue;
    const key = String(o.customer_id);
    const cur = stats.get(key) ?? {
      count: 0,
      spent: 0n,
      currency: String(o.currency ?? baseCurrency),
    };
    cur.count += 1;
    if (
      o.payment_status === "paid" ||
      o.payment_status === "partially_refunded" ||
      o.payment_status === "refunded"
    ) {
      const net = BigInt(String(o.total_minor ?? 0)) - BigInt(String(o.refunded_minor ?? 0));
      if (net > 0n) cur.spent += net;
    }
    stats.set(key, cur);
  }

  return {
    data: (customers ?? []).map((c) => {
      const st = stats.get(String(c.id));
      return {
        id: String(c.id),
        email: String(c.email),
        first_name: String(c.first_name),
        last_name: String(c.last_name),
        phone: c.phone ? String(c.phone) : null,
        order_count: st?.count ?? 0,
        total_spent_minor: (st?.spent ?? 0n).toString(),
        currency: st?.currency ?? baseCurrency,
        created_at: String(c.created_at),
      };
    }),
    error: null,
  };
}

export async function getTenantCommerceSettings(tenantId: string): Promise<{
  shippingMethods: ShippingMethodRecord[];
  taxSettings: TaxSettingsRecord;
  discountCodes: DiscountCodeRecord[];
  paymentSettings: MerchantPaymentSettingsView;
}> {
  const defaultTax: TaxSettingsRecord = {
    tenant_id: tenantId,
    is_enabled: false,
    tax_label: "VAT",
    rate_bps: 0,
    prices_include_tax: false,
  };
  const defaultPayment: MerchantPaymentSettingsView = {
    tenant_id: tenantId,
    provider: "paystack",
    mode: "unconfigured",
    public_key: null,
    has_secret_key: false,
    subaccount_code: null,
    platform_fee_bps: 0,
    fee_bearer: "subaccount",
    is_test_mode: true,
    is_enabled: false,
    verified_at: null,
  };

  if (!isSupabaseConfigured()) {
    return {
      shippingMethods: [],
      taxSettings: defaultTax,
      discountCodes: [],
      paymentSettings: defaultPayment,
    };
  }

  const supabase = await createSupabaseServerClient();
  const [{ data: ships }, { data: tax }, { data: discounts }, { data: pay }] = await Promise.all([
    supabase
      .from("shipping_methods")
      .select(
        "id, tenant_id, name, description, method_type, zone_country_codes, amount_minor, currency, min_order_minor, estimated_delivery, is_active, sort_order",
      )
      .eq("tenant_id", tenantId)
      .order("sort_order", { ascending: true }),
    supabase
      .from("tax_settings")
      .select("tenant_id, is_enabled, tax_label, rate_bps, prices_include_tax")
      .eq("tenant_id", tenantId)
      .maybeSingle(),
    supabase
      .from("discount_codes")
      .select(
        "id, tenant_id, code, discount_type, value_amount, currency, min_purchase_minor, max_uses, used_count, starts_at, expires_at, is_active",
      )
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false }),
    supabase
      .from("merchant_payment_settings")
      .select(
        "tenant_id, provider, mode, public_key, encrypted_secret_key, subaccount_code, platform_fee_bps, fee_bearer, is_test_mode, is_enabled, verified_at",
      )
      .eq("tenant_id", tenantId)
      .eq("provider", "paystack")
      .maybeSingle(),
  ]);

  return {
    shippingMethods: (ships ?? []).map((s) => ({
      id: String(s.id),
      tenant_id: String(s.tenant_id),
      name: String(s.name),
      description: s.description ? String(s.description) : null,
      method_type: s.method_type as ShippingMethodRecord["method_type"],
      zone_country_codes: Array.isArray(s.zone_country_codes) ? s.zone_country_codes.map(String) : [],
      amount_minor: String(s.amount_minor ?? "0"),
      currency: String(s.currency ?? "NGN"),
      min_order_minor: String(s.min_order_minor ?? "0"),
      estimated_delivery: s.estimated_delivery ? String(s.estimated_delivery) : null,
      is_active: Boolean(s.is_active),
      sort_order: Number(s.sort_order ?? 0),
    })),
    taxSettings: tax
      ? {
          tenant_id: String(tax.tenant_id),
          is_enabled: Boolean(tax.is_enabled),
          tax_label: String(tax.tax_label ?? "VAT"),
          rate_bps: Number(tax.rate_bps ?? 0),
          prices_include_tax: Boolean(tax.prices_include_tax),
        }
      : defaultTax,
    discountCodes: (discounts ?? []).map((d) => ({
      id: String(d.id),
      tenant_id: String(d.tenant_id),
      code: String(d.code),
      discount_type: d.discount_type as DiscountCodeRecord["discount_type"],
      value_amount: String(d.value_amount ?? "0"),
      currency: String(d.currency ?? "NGN"),
      min_purchase_minor: String(d.min_purchase_minor ?? "0"),
      max_uses: d.max_uses !== null && d.max_uses !== undefined ? Number(d.max_uses) : null,
      used_count: Number(d.used_count ?? 0),
      starts_at: d.starts_at ? String(d.starts_at) : null,
      expires_at: d.expires_at ? String(d.expires_at) : null,
      is_active: Boolean(d.is_active),
    })),
    paymentSettings: pay
      ? {
          tenant_id: String(pay.tenant_id),
          provider: "paystack",
          mode: pay.mode as MerchantPaymentMode,
          public_key: pay.public_key ? String(pay.public_key) : null,
          // NEVER return ciphertext or decrypted secret to UI!
          has_secret_key: Boolean(pay.encrypted_secret_key),
          subaccount_code: pay.subaccount_code ? String(pay.subaccount_code) : null,
          platform_fee_bps: Number(pay.platform_fee_bps ?? 0),
          fee_bearer: pay.fee_bearer === "account" ? "account" : "subaccount",
          is_test_mode: Boolean(pay.is_test_mode),
          is_enabled: Boolean(pay.is_enabled),
          verified_at: pay.verified_at ? String(pay.verified_at) : null,
        }
      : defaultPayment,
  };
}

export async function getTenantSalesSummary(tenantId: string): Promise<{
  totalOrders: number;
  paidOrders: number;
  grossRevenueMinor: string;
  totalRefundedMinor: string;
  netRevenueMinor: string;
  customerCount: number;
}> {
  if (!isSupabaseConfigured()) {
    return {
      totalOrders: 0,
      paidOrders: 0,
      grossRevenueMinor: "0",
      totalRefundedMinor: "0",
      netRevenueMinor: "0",
      customerCount: 0,
    };
  }

  const supabase = await createSupabaseServerClient();
  const [{ data: orders }, { count: customerCount }] = await Promise.all([
    supabase
      .from("orders")
      .select("total_minor, refunded_minor, payment_status")
      .eq("tenant_id", tenantId),
    supabase.from("customers").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId),
  ]);

  let paidOrders = 0;
  let gross = 0n;
  let refunded = 0n;
  for (const o of orders ?? []) {
    if (
      o.payment_status === "paid" ||
      o.payment_status === "partially_refunded" ||
      o.payment_status === "refunded"
    ) {
      paidOrders += 1;
      gross += BigInt(String(o.total_minor ?? 0));
      refunded += BigInt(String(o.refunded_minor ?? 0));
    }
  }
  const net = gross - refunded;

  return {
    totalOrders: orders?.length ?? 0,
    paidOrders,
    grossRevenueMinor: gross.toString(),
    totalRefundedMinor: refunded.toString(),
    netRevenueMinor: (net > 0n ? net : 0n).toString(),
    customerCount: customerCount ?? 0,
  };
}
