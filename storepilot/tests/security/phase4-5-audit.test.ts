import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const MIGRATION_006 = fs.readFileSync(
  path.join(ROOT, "supabase/migrations/20261230000006_phase4_storefronts.sql"),
  "utf8",
);
const MIGRATION_007 = fs.readFileSync(
  path.join(ROOT, "supabase/migrations/20261230000007_phase5_catalog_and_inventory.sql"),
  "utf8",
);

describe("Phase 4 & 5 static SQL & security audit", () => {
  it("enforces ENABLE and FORCE RLS on all Phase 4 & 5 tables", () => {
    const tables = [
      { sql: MIGRATION_006, name: "storefront_configs" },
      { sql: MIGRATION_007, name: "categories" },
      { sql: MIGRATION_007, name: "products" },
      { sql: MIGRATION_007, name: "product_images" },
      { sql: MIGRATION_007, name: "product_variants" },
      { sql: MIGRATION_007, name: "inventory_locations" },
      { sql: MIGRATION_007, name: "inventory_items" },
      { sql: MIGRATION_007, name: "stock_movements" },
      { sql: MIGRATION_007, name: "digital_assets" },
    ];

    for (const t of tables) {
      expect(t.sql).toMatch(new RegExp(`ALTER TABLE public\\.${t.name} ENABLE ROW LEVEL SECURITY`, "i"));
      expect(t.sql).toMatch(new RegExp(`ALTER TABLE public\\.${t.name} FORCE ROW LEVEL SECURITY`, "i"));
    }
  });

  it("blocks executable and SVG uploads in store-public storage policies", () => {
    expect(MIGRATION_006).toMatch(/exe\|sh\|bat\|cmd\|js\|mjs\|cjs\|php\|py\|rb\|html\|htm\|svg/i);
  });

  it("keeps stock_movements append-only and blocks negative stock atomically", () => {
    expect(MIGRATION_007).toMatch(/REVOKE UPDATE, DELETE, TRUNCATE ON public\.stock_movements/i);
    expect(MIGRATION_007).toMatch(/FOR UPDATE/i);
    expect(MIGRATION_007).toMatch(/allow_negative_stock/i);
  });

  it("keeps private cost_price_minor and digital_assets storage_path out of public RPCs", () => {
    const publicProductRpc = MIGRATION_007.slice(
      MIGRATION_007.indexOf("CREATE OR REPLACE FUNCTION public.get_public_storefront_products("),
    );
    const returnsBlock = publicProductRpc.slice(0, publicProductRpc.indexOf("LANGUAGE plpgsql"));
    expect(returnsBlock).not.toMatch(/cost_price_minor/i);
    expect(returnsBlock).not.toMatch(/storage_path/i);
    expect(returnsBlock).not.toMatch(/tenant_id/i);
  });

  it("uses SHA-256 hashing for preview tokens and owner/admin guards for storefront publishing", () => {
    const serviceSrc = fs.readFileSync(path.join(ROOT, "src/modules/storefront/service.ts"), "utf8");
    expect(serviceSrc).toContain('createHash("sha256")');
    expect(MIGRATION_006).toMatch(/guard_storefront_publish_columns/i);
    expect(MIGRATION_006).toMatch(/publish_storefront/i);
  });
});
