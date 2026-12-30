import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isSupabaseConfigured } from "@/config/env";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  buildStorefrontMetadata,
  loadStorefrontForRequest,
  safeDecodeTenantKey,
} from "@/app/sites/[tenantKey]/_lib";
import {
  hashLookupToken,
  resolveStorefrontTenantByKey,
} from "@/modules/commerce/service";
import {
  OrdersLookupClient,
  type LookedUpOrder,
} from "@/app/sites/[tenantKey]/orders/orders-lookup-client";

interface PageProps {
  params: Promise<{ tenantKey: string }>;
  searchParams: Promise<{ order?: string; token?: string; preview?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { tenantKey } = await params;
  const decodedKey = safeDecodeTenantKey(tenantKey);
  if (!decodedKey) return { title: "Orders", robots: { index: false, follow: false } };
  const { bundle } = await loadStorefrontForRequest(decodedKey, null);
  return {
    ...buildStorefrontMetadata({ bundle, pageTitle: "Orders" }),
    robots: { index: false, follow: false },
  };
}

export default async function StorefrontOrdersPage({ params, searchParams }: PageProps) {
  const { tenantKey } = await params;
  const sp = await searchParams;
  const decodedKey = safeDecodeTenantKey(tenantKey);
  if (!decodedKey) notFound();

  const [{ bundle, doc, effectivePreviewToken }, tenant] = await Promise.all([
    loadStorefrontForRequest(decodedKey, sp.preview),
    resolveStorefrontTenantByKey(decodedKey),
  ]);
  if (!bundle || !doc || !tenant) notFound();

  const orderParam = String(sp.order ?? "").trim();
  const tokenParam = String(sp.token ?? "").trim();

  let initialOrder: LookedUpOrder | null = null;
  let initialError: string | null = null;
  const authenticatedOrders: LookedUpOrder[] = [];

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();

    if (orderParam && tokenParam) {
      const { data: lookupRows } = await admin.rpc("get_guest_order_by_lookup", {
        p_order_number: orderParam,
        p_lookup_token_hash: hashLookupToken(tokenParam),
      });

      const found = Array.isArray(lookupRows) ? lookupRows[0] : null;
      if (!found) {
        initialError = "No order matched that order number and lookup token.";
      } else {
        const { data: ordMeta } = await admin
          .from("orders")
          .select("id, payment_status")
          .eq("tenant_id", tenant.tenantId)
          .ilike("order_number", orderParam)
          .maybeSingle();

        let entitlements: LookedUpOrder["entitlements"] = [];
        if (ordMeta?.id && (ordMeta.payment_status === "paid" || ordMeta.payment_status === "partially_refunded")) {
          const { data: ents } = await admin
            .from("digital_entitlements")
            .select("id, download_count, download_limit, expires_at, revoked_at, digital_assets(file_name)")
            .eq("order_id", ordMeta.id)
            .is("revoked_at", null);
          entitlements = (ents ?? []).map((e) => {
            const asset = Array.isArray(e.digital_assets) ? e.digital_assets[0] : e.digital_assets;
            return {
              id: String(e.id),
              file_name: String((asset as { file_name?: string } | null)?.file_name ?? "Download"),
              download_count: Number(e.download_count ?? 0),
              download_limit: e.download_limit !== null ? Number(e.download_limit) : null,
              expires_at: e.expires_at ? String(e.expires_at) : null,
            };
          });
        }

        initialOrder = {
          order_number: String(found.order_number),
          currency: String(found.currency),
          subtotal_minor: String(found.subtotal_minor),
          discount_minor: String(found.discount_minor),
          shipping_minor: String(found.shipping_minor),
          tax_minor: String(found.tax_minor),
          total_minor: String(found.total_minor),
          payment_status: String(found.payment_status),
          fulfilment_status: String(found.fulfilment_status),
          shipping_method_name: String(found.shipping_method_name),
          tracking_carrier: found.tracking_carrier ? String(found.tracking_carrier) : null,
          tracking_number: found.tracking_number ? String(found.tracking_number) : null,
          tracking_url: found.tracking_url ? String(found.tracking_url) : null,
          customer_first_name: String(found.customer_first_name),
          created_at: String(found.created_at),
          items: Array.isArray(found.items)
            ? (found.items as LookedUpOrder["items"])
            : [],
          entitlements,
        };
      }
    }

    // Authenticated customer order history (strictly scoped to this tenant + auth.uid())
    try {
      const supabase = await createSupabaseServerClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { data: myOrders } = await admin
          .from("orders")
          .select(
            "id, order_number, currency, subtotal_minor, discount_minor, shipping_minor, tax_minor, total_minor, payment_status, fulfilment_status, shipping_method_name, tracking_carrier, tracking_number, tracking_url, customer_first_name, created_at, order_items(product_name_snapshot, variant_title_snapshot, product_type, unit_price_minor, quantity, line_total_minor)",
          )
          .eq("tenant_id", tenant.tenantId)
          .eq("auth_user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(20);

        for (const row of myOrders ?? []) {
          const { data: ents } =
            row.payment_status === "paid" || row.payment_status === "partially_refunded"
              ? await admin
                  .from("digital_entitlements")
                  .select("id, download_count, download_limit, expires_at, revoked_at, digital_assets(file_name)")
                  .eq("order_id", row.id)
                  .is("revoked_at", null)
              : { data: [] };

          authenticatedOrders.push({
            order_number: String(row.order_number),
            currency: String(row.currency),
            subtotal_minor: String(row.subtotal_minor),
            discount_minor: String(row.discount_minor),
            shipping_minor: String(row.shipping_minor),
            tax_minor: String(row.tax_minor),
            total_minor: String(row.total_minor),
            payment_status: String(row.payment_status),
            fulfilment_status: String(row.fulfilment_status),
            shipping_method_name: String(row.shipping_method_name),
            tracking_carrier: row.tracking_carrier ? String(row.tracking_carrier) : null,
            tracking_number: row.tracking_number ? String(row.tracking_number) : null,
            tracking_url: row.tracking_url ? String(row.tracking_url) : null,
            customer_first_name: String(row.customer_first_name),
            created_at: String(row.created_at),
            items: Array.isArray(row.order_items)
              ? row.order_items.map((oi) => ({
                  product_name: String(oi.product_name_snapshot),
                  variant_title: oi.variant_title_snapshot
                    ? String(oi.variant_title_snapshot)
                    : null,
                  product_type: String(oi.product_type),
                  unit_price_minor: String(oi.unit_price_minor),
                  quantity: Number(oi.quantity),
                  line_total_minor: String(oi.line_total_minor),
                }))
              : [],
            entitlements: (ents ?? []).map((e) => {
              const asset = Array.isArray(e.digital_assets)
                ? e.digital_assets[0]
                : e.digital_assets;
              return {
                id: String(e.id),
                file_name: String((asset as { file_name?: string } | null)?.file_name ?? "Download"),
                download_count: Number(e.download_count ?? 0),
                download_limit: e.download_limit !== null ? Number(e.download_limit) : null,
                expires_at: e.expires_at ? String(e.expires_at) : null,
              };
            }),
          });
        }
      }
    } catch {
      // Ignore auth read errors on public storefront lookup page
    }
  }

  const basePath = `/sites/${encodeURIComponent(decodedKey)}`;

  return (
    <StorefrontShell
      basePath={basePath}
      previewToken={effectivePreviewToken}
      storeName={bundle.store_name}
      businessName={bundle.business_name}
      logoPath={bundle.logo_path}
      supportEmail={bundle.support_email}
      contactPhone={bundle.contact_phone}
      address={bundle.address_json}
      themeKey={bundle.theme_key}
      doc={doc}
      isPreview={bundle.is_preview}
    >
      <OrdersLookupClient
        tenantKey={decodedKey}
        basePath={basePath}
        primaryColor={doc.colors.primary}
        initialOrderNumber={orderParam}
        initialToken={tokenParam}
        initialOrder={initialOrder}
        initialError={initialError}
        authenticatedOrders={authenticatedOrders}
      />
    </StorefrontShell>
  );
}
