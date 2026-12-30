import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const rootDir = path.resolve(__dirname, "../..");

function read(relPath: string): string {
  return fs.readFileSync(path.join(rootDir, relPath), "utf8");
}

describe("Phase 6 security & isolation audit", () => {
  const migration = read("supabase/migrations/20261230000008_phase6_commerce_orders_paystack.sql");

  it("enables and forces RLS on all 15 Phase 6 tables", () => {
    const tables = [
      "merchant_payment_settings",
      "tax_settings",
      "shipping_methods",
      "discount_codes",
      "customers",
      "carts",
      "cart_items",
      "orders",
      "order_items",
      "order_events",
      "payments",
      "payment_refunds",
      "payment_webhook_events",
      "digital_entitlements",
      "inventory_reservations",
    ];
    for (const t of tables) {
      expect(migration).toContain(`ALTER TABLE public.${t} ENABLE ROW LEVEL SECURITY;`);
      expect(migration).toContain(`ALTER TABLE public.${t} FORCE ROW LEVEL SECURITY;`);
    }
  });

  it("uses private.is_tenant_member (not undefined helpers) and valid audit actor_type", () => {
    expect(migration).not.toContain("public.has_tenant_role(");
    expect(migration).not.toContain("public.is_tenant_member(");
    expect(migration).toContain("private.is_tenant_member(");
    expect(migration).toContain("'merchant_user'");
  });

  it("enforces immutability, webhook isolation, and idempotent payment commit", () => {
    expect(migration).toContain("REVOKE UPDATE, DELETE, TRUNCATE ON public.order_items FROM anon, authenticated;");
    expect(migration).toContain("REVOKE UPDATE, DELETE, TRUNCATE ON public.order_events FROM anon, authenticated;");
    expect(migration).toContain("REVOKE ALL ON public.payment_webhook_events FROM anon, authenticated;");
    expect(migration).toContain("REVOKE ALL ON public.carts FROM anon, authenticated;");
    expect(migration).toContain("REVOKE ALL ON public.cart_items FROM anon, authenticated;");
    expect(migration).toContain("FOR UPDATE");
    expect(migration).toContain("Amount or currency mismatch on verified payment");
    expect(migration).toContain("AND o.lookup_token_hash = p_lookup_token_hash");
  });

  it("never returns encrypted or decrypted payment secrets to dashboard UI", () => {
    const service = read("src/modules/commerce/service.ts");
    expect(service).toContain("has_secret_key: Boolean(pay.encrypted_secret_key)");
    const settingsClient = read("src/app/dashboard/settings/commerce/commerce-settings-client.tsx");
    expect(settingsClient).not.toContain("encrypted_secret_key");
  });

  it("validates raw webhook signature and never exposes permanent public digital URLs", () => {
    const webhook = read("src/app/api/webhooks/paystack/route.ts");
    expect(webhook).toContain("await req.text()");
    expect(webhook).toContain("verifyPaystackSignature");
    expect(webhook).toContain("payment_webhook_events");

    const digital = read("src/app/api/digital/[token]/route.ts");
    expect(digital).toContain('from("store-private")');
    expect(digital).toContain("createSignedUrl");
    expect(digital).not.toContain("getPublicUrl");
  });
});
