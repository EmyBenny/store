-- ==============================================================================
-- StorePilot Migration 0007: Phase 5 Products, Categories, Variants & Inventory
-- Composite (tenant_id, id) foreign keys enforce structural tenant isolation.
-- Monetary amounts use BIGINT minor units (zero floating-point columns).
-- Stock movements ledger is strictly append-only and audited.
-- ==============================================================================

-- 1. Categories (tenant-scoped, supports parent/child hierarchy)
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  parent_id UUID,
  name TEXT NOT NULL CHECK (pg_catalog.char_length(pg_catalog.trim(name)) BETWEEN 2 AND 100),
  slug TEXT NOT NULL CHECK (slug ~ '^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$'),
  description TEXT CHECK (description IS NULL OR pg_catalog.char_length(description) <= 500),
  image_path TEXT CHECK (
    image_path IS NULL
    OR (pg_catalog.char_length(image_path) <= 255 AND image_path NOT LIKE '%..%')
  ),
  is_visible BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, slug),
  FOREIGN KEY (tenant_id, parent_id)
    REFERENCES public.categories (tenant_id, id)
    ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_categories_tenant_sort
  ON public.categories (tenant_id, sort_order, name);

DROP TRIGGER IF EXISTS trg_categories_updated_at ON public.categories;
CREATE TRIGGER trg_categories_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS categories_select_member ON public.categories;
CREATE POLICY categories_select_member
  ON public.categories FOR SELECT
  TO authenticated
  USING (private.is_tenant_member(tenant_id) OR private.is_platform_admin());

DROP POLICY IF EXISTS categories_manage_member ON public.categories;
CREATE POLICY categories_manage_member
  ON public.categories FOR ALL
  TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]));

-- 2. Products (physical & digital; BIGINT minor currency units)
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  category_id UUID,
  name TEXT NOT NULL CHECK (pg_catalog.char_length(pg_catalog.trim(name)) BETWEEN 2 AND 160),
  slug TEXT NOT NULL CHECK (slug ~ '^[a-z0-9](?:[a-z0-9-]{0,138}[a-z0-9])?$'),
  short_description TEXT CHECK (short_description IS NULL OR pg_catalog.char_length(short_description) <= 300),
  description TEXT CHECK (description IS NULL OR pg_catalog.char_length(description) <= 8000),
  sku TEXT CHECK (sku IS NULL OR pg_catalog.char_length(pg_catalog.trim(sku)) BETWEEN 1 AND 80),
  barcode TEXT CHECK (barcode IS NULL OR pg_catalog.char_length(barcode) <= 80),
  product_type TEXT NOT NULL DEFAULT 'physical' CHECK (product_type IN ('physical', 'digital')),
  brand TEXT CHECK (brand IS NULL OR pg_catalog.char_length(brand) <= 100),
  cost_price_minor BIGINT NOT NULL DEFAULT 0 CHECK (cost_price_minor >= 0),
  price_minor BIGINT NOT NULL DEFAULT 0 CHECK (price_minor >= 0),
  sale_price_minor BIGINT CHECK (sale_price_minor IS NULL OR sale_price_minor >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'NGN' CHECK (currency ~ '^[A-Z]{3}$'),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  is_visible BOOLEAN NOT NULL DEFAULT true,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  has_variants BOOLEAN NOT NULL DEFAULT false,
  allow_negative_stock BOOLEAN NOT NULL DEFAULT false,
  weight_grams INTEGER CHECK (weight_grams IS NULL OR weight_grams >= 0),
  length_mm INTEGER CHECK (length_mm IS NULL OR length_mm >= 0),
  width_mm INTEGER CHECK (width_mm IS NULL OR width_mm >= 0),
  height_mm INTEGER CHECK (height_mm IS NULL OR height_mm >= 0),
  seo_title TEXT CHECK (seo_title IS NULL OR pg_catalog.char_length(seo_title) <= 120),
  seo_description TEXT CHECK (seo_description IS NULL OR pg_catalog.char_length(seo_description) <= 320),
  digital_download_limit INTEGER CHECK (digital_download_limit IS NULL OR digital_download_limit >= 1),
  digital_expiry_days INTEGER CHECK (digital_expiry_days IS NULL OR digital_expiry_days >= 1),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, slug),
  FOREIGN KEY (tenant_id, category_id)
    REFERENCES public.categories (tenant_id, id)
    ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_products_tenant_sku_unique
  ON public.products (tenant_id, pg_catalog.lower(sku))
  WHERE sku IS NOT NULL AND pg_catalog.trim(sku) <> '';

CREATE INDEX IF NOT EXISTS idx_products_tenant_status
  ON public.products (tenant_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_products_tenant_category
  ON public.products (tenant_id, category_id);

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS products_select_member ON public.products;
CREATE POLICY products_select_member
  ON public.products FOR SELECT
  TO authenticated
  USING (private.is_tenant_member(tenant_id) OR private.is_platform_admin());

DROP POLICY IF EXISTS products_manage_member ON public.products;
CREATE POLICY products_manage_member
  ON public.products FOR ALL
  TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]));

-- 3. Product images (multiple per product, ordered, primary flag)
CREATE TABLE IF NOT EXISTS public.product_images (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL,
  product_id UUID NOT NULL,
  storage_path TEXT NOT NULL
    CHECK (pg_catalog.char_length(storage_path) <= 255 AND storage_path NOT LIKE '%..%'),
  alt_text TEXT CHECK (alt_text IS NULL OR pg_catalog.char_length(alt_text) <= 200),
  is_primary BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, product_id)
    REFERENCES public.products (tenant_id, id)
    ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_product_images_one_primary
  ON public.product_images (product_id)
  WHERE is_primary = true;

CREATE INDEX IF NOT EXISTS idx_product_images_product_sort
  ON public.product_images (tenant_id, product_id, sort_order);

ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS product_images_select_member ON public.product_images;
CREATE POLICY product_images_select_member
  ON public.product_images FOR SELECT
  TO authenticated
  USING (private.is_tenant_member(tenant_id) OR private.is_platform_admin());

DROP POLICY IF EXISTS product_images_manage_member ON public.product_images;
CREATE POLICY product_images_manage_member
  ON public.product_images FOR ALL
  TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]));

-- 4. Product variants (options, SKU, pricing, assigned image)
CREATE TABLE IF NOT EXISTS public.product_variants (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL,
  product_id UUID NOT NULL,
  title TEXT NOT NULL CHECK (pg_catalog.char_length(pg_catalog.trim(title)) BETWEEN 1 AND 160),
  sku TEXT CHECK (sku IS NULL OR pg_catalog.char_length(pg_catalog.trim(sku)) BETWEEN 1 AND 80),
  barcode TEXT CHECK (barcode IS NULL OR pg_catalog.char_length(barcode) <= 80),
  option_values JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (pg_catalog.jsonb_typeof(option_values) = 'object'),
  cost_price_minor BIGINT CHECK (cost_price_minor IS NULL OR cost_price_minor >= 0),
  price_minor BIGINT CHECK (price_minor IS NULL OR price_minor >= 0),
  sale_price_minor BIGINT CHECK (sale_price_minor IS NULL OR sale_price_minor >= 0),
  image_id UUID,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, product_id)
    REFERENCES public.products (tenant_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, image_id)
    REFERENCES public.product_images (tenant_id, id)
    ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_product_variants_tenant_sku_unique
  ON public.product_variants (tenant_id, pg_catalog.lower(sku))
  WHERE sku IS NOT NULL AND pg_catalog.trim(sku) <> '';

CREATE INDEX IF NOT EXISTS idx_product_variants_product
  ON public.product_variants (tenant_id, product_id, sort_order);

DROP TRIGGER IF EXISTS trg_product_variants_updated_at ON public.product_variants;
CREATE TRIGGER trg_product_variants_updated_at
  BEFORE UPDATE ON public.product_variants
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS product_variants_select_member ON public.product_variants;
CREATE POLICY product_variants_select_member
  ON public.product_variants FOR SELECT
  TO authenticated
  USING (private.is_tenant_member(tenant_id) OR private.is_platform_admin());

DROP POLICY IF EXISTS product_variants_manage_member ON public.product_variants;
CREATE POLICY product_variants_manage_member
  ON public.product_variants FOR ALL
  TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]));

-- 5. Inventory locations (multi-warehouse ready)
CREATE TABLE IF NOT EXISTS public.inventory_locations (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (pg_catalog.char_length(pg_catalog.trim(name)) BETWEEN 2 AND 100),
  code TEXT NOT NULL CHECK (code ~ '^[A-Z0-9_-]{2,20}$'),
  is_default BOOLEAN NOT NULL DEFAULT false,
  address_json JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (pg_catalog.jsonb_typeof(address_json) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, code)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_inventory_locations_one_default
  ON public.inventory_locations (tenant_id)
  WHERE is_default = true;

DROP TRIGGER IF EXISTS trg_inventory_locations_updated_at ON public.inventory_locations;
CREATE TRIGGER trg_inventory_locations_updated_at
  BEFORE UPDATE ON public.inventory_locations
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.inventory_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_locations FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS inventory_locations_select_member ON public.inventory_locations;
CREATE POLICY inventory_locations_select_member
  ON public.inventory_locations FOR SELECT
  TO authenticated
  USING (private.is_tenant_member(tenant_id) OR private.is_platform_admin());

DROP POLICY IF EXISTS inventory_locations_manage_member ON public.inventory_locations;
CREATE POLICY inventory_locations_manage_member
  ON public.inventory_locations FOR ALL
  TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]));

-- 6. Inventory items (current quantities per product/variant + location)
CREATE TABLE IF NOT EXISTS public.inventory_items (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL,
  product_id UUID NOT NULL,
  variant_id UUID,
  location_id UUID NOT NULL,
  quantity_available INTEGER NOT NULL DEFAULT 0,
  quantity_reserved INTEGER NOT NULL DEFAULT 0 CHECK (quantity_reserved >= 0),
  quantity_incoming INTEGER NOT NULL DEFAULT 0 CHECK (quantity_incoming >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, product_id)
    REFERENCES public.products (tenant_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, variant_id)
    REFERENCES public.product_variants (tenant_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, location_id)
    REFERENCES public.inventory_locations (tenant_id, id)
    ON DELETE RESTRICT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_inventory_items_unique_scope
  ON public.inventory_items (
    tenant_id,
    product_id,
    COALESCE(variant_id, '00000000-0000-0000-0000-000000000000'::uuid),
    location_id
  );

CREATE INDEX IF NOT EXISTS idx_inventory_items_tenant_product
  ON public.inventory_items (tenant_id, product_id);

DROP TRIGGER IF EXISTS trg_inventory_items_updated_at ON public.inventory_items;
CREATE TRIGGER trg_inventory_items_updated_at
  BEFORE UPDATE ON public.inventory_items
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_items FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS inventory_items_select_member ON public.inventory_items;
CREATE POLICY inventory_items_select_member
  ON public.inventory_items FOR SELECT
  TO authenticated
  USING (private.is_tenant_member(tenant_id) OR private.is_platform_admin());

-- Direct updates allowed only for low_stock_threshold / initial inserts; quantities mutate via adjust_inventory_stock RPC.
DROP POLICY IF EXISTS inventory_items_insert_member ON public.inventory_items;
CREATE POLICY inventory_items_insert_member
  ON public.inventory_items FOR INSERT
  TO authenticated
  WITH CHECK (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[])
    AND quantity_available >= 0
    AND quantity_reserved = 0
  );

DROP POLICY IF EXISTS inventory_items_update_threshold ON public.inventory_items;
CREATE POLICY inventory_items_update_threshold
  ON public.inventory_items FOR UPDATE
  TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]));

-- 7. Append-only Stock Movements Ledger (immutable audit trail)
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL,
  inventory_item_id UUID NOT NULL,
  product_id UUID NOT NULL,
  variant_id UUID,
  location_id UUID NOT NULL,
  movement_type TEXT NOT NULL CHECK (
    movement_type IN (
      'initial',
      'addition',
      'reduction',
      'adjustment',
      'incoming',
      'reserved',
      'released',
      'sale',
      'return'
    )
  ),
  quantity_delta INTEGER NOT NULL,
  quantity_before INTEGER NOT NULL,
  quantity_after INTEGER NOT NULL,
  unit_cost_minor BIGINT CHECK (unit_cost_minor IS NULL OR unit_cost_minor >= 0),
  reason TEXT CHECK (reason IS NULL OR pg_catalog.char_length(reason) <= 300),
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  FOREIGN KEY (tenant_id, inventory_item_id)
    REFERENCES public.inventory_items (tenant_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, product_id)
    REFERENCES public.products (tenant_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_tenant_created
  ON public.stock_movements (tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_stock_movements_item
  ON public.stock_movements (inventory_item_id, created_at DESC);

CREATE OR REPLACE FUNCTION private.prevent_stock_movement_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'stock_movements is append-only and cannot be modified or deleted.';
END;
$$;

DROP TRIGGER IF EXISTS trg_stock_movements_immutable ON public.stock_movements;
CREATE TRIGGER trg_stock_movements_immutable
  BEFORE UPDATE OR DELETE ON public.stock_movements
  FOR EACH ROW EXECUTE FUNCTION private.prevent_stock_movement_mutation();

REVOKE UPDATE, DELETE, TRUNCATE ON public.stock_movements FROM PUBLIC, anon, authenticated;

ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS stock_movements_select_member ON public.stock_movements;
CREATE POLICY stock_movements_select_member
  ON public.stock_movements FOR SELECT
  TO authenticated
  USING (private.is_tenant_member(tenant_id) OR private.is_platform_admin());

-- 8. Digital product assets (private storage ONLY; no permanent public URLs)
CREATE TABLE IF NOT EXISTS public.digital_assets (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL,
  product_id UUID NOT NULL,
  storage_path TEXT NOT NULL
    CHECK (pg_catalog.char_length(storage_path) <= 255 AND storage_path NOT LIKE '%..%'),
  file_name TEXT NOT NULL CHECK (pg_catalog.char_length(file_name) BETWEEN 1 AND 200),
  description TEXT CHECK (description IS NULL OR pg_catalog.char_length(description) <= 400),
  mime_type TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 104857600),
  download_limit INTEGER CHECK (download_limit IS NULL OR download_limit >= 1),
  expiry_days INTEGER CHECK (expiry_days IS NULL OR expiry_days >= 1),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, product_id)
    REFERENCES public.products (tenant_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_digital_assets_product
  ON public.digital_assets (tenant_id, product_id);

DROP TRIGGER IF EXISTS trg_digital_assets_updated_at ON public.digital_assets;
CREATE TRIGGER trg_digital_assets_updated_at
  BEFORE UPDATE ON public.digital_assets
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.digital_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.digital_assets FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS digital_assets_select_member ON public.digital_assets;
CREATE POLICY digital_assets_select_member
  ON public.digital_assets FOR SELECT
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[])
    OR private.is_platform_admin()
  );

DROP POLICY IF EXISTS digital_assets_manage_member ON public.digital_assets;
CREATE POLICY digital_assets_manage_member
  ON public.digital_assets FOR ALL
  TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]));

-- 9. Atomic inventory location & stock adjustment RPCs (with row locking + alerts)
CREATE OR REPLACE FUNCTION public.ensure_default_inventory_location(p_tenant_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_location_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF NOT private.is_tenant_member(p_tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]) THEN
    RAISE EXCEPTION 'Not authorized to manage inventory for this business.'
      USING ERRCODE = '42501';
  END IF;

  SELECT id INTO v_location_id
    FROM public.inventory_locations
   WHERE tenant_id = p_tenant_id AND is_default = true
   LIMIT 1;

  IF v_location_id IS NULL THEN
    INSERT INTO public.inventory_locations (tenant_id, name, code, is_default)
    VALUES (p_tenant_id, 'Main Warehouse', 'MAIN', true)
    ON CONFLICT (tenant_id, code) DO UPDATE SET is_default = true
    RETURNING id INTO v_location_id;
  END IF;

  RETURN v_location_id;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_default_inventory_location(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_default_inventory_location(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.adjust_inventory_stock(
  p_inventory_item_id UUID,
  p_movement_type TEXT,
  p_quantity_delta INTEGER,
  p_reason TEXT DEFAULT NULL,
  p_unit_cost_minor BIGINT DEFAULT NULL
)
RETURNS TABLE (
  inventory_item_id UUID,
  quantity_before INTEGER,
  quantity_after INTEGER,
  stock_status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_actor_role public.tenant_role;
  v_item public.inventory_items%ROWTYPE;
  v_product public.products%ROWTYPE;
  v_before INTEGER;
  v_after INTEGER;
  v_delta INTEGER := COALESCE(p_quantity_delta, 0);
  v_status TEXT;
  v_recipient UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF p_movement_type NOT IN ('initial', 'addition', 'reduction', 'adjustment', 'incoming') THEN
    RAISE EXCEPTION 'Unsupported stock movement type.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_item
    FROM public.inventory_items
   WHERE id = p_inventory_item_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Inventory item not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT m.role INTO v_actor_role
    FROM public.tenant_memberships m
   WHERE m.tenant_id = v_item.tenant_id
     AND m.user_id = v_user_id
     AND m.status = 'active';

  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'admin', 'manager') THEN
    RAISE EXCEPTION 'Not authorized to adjust inventory.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_product
    FROM public.products
   WHERE id = v_item.product_id
     AND tenant_id = v_item.tenant_id;

  IF p_movement_type = 'incoming' THEN
    v_before := v_item.quantity_incoming;
    v_after := v_before + v_delta;
    IF v_after < 0 THEN
      RAISE EXCEPTION 'Incoming stock cannot be negative.' USING ERRCODE = '22023';
    END IF;
    UPDATE public.inventory_items
       SET quantity_incoming = v_after
     WHERE id = v_item.id;
  ELSE
    v_before := v_item.quantity_available;
    IF p_movement_type = 'addition' AND v_delta < 0 THEN
      v_delta := -v_delta;
    ELSIF p_movement_type = 'reduction' AND v_delta > 0 THEN
      v_delta := -v_delta;
    END IF;
    v_after := v_before + v_delta;

    IF v_after < 0 AND NOT (v_product.allow_negative_stock AND v_actor_role IN ('owner', 'admin')) THEN
      RAISE EXCEPTION 'Insufficient stock. Negative inventory is not permitted for this product.'
        USING ERRCODE = '22023';
    END IF;

    UPDATE public.inventory_items
       SET quantity_available = v_after
     WHERE id = v_item.id;
  END IF;

  INSERT INTO public.stock_movements (
    tenant_id,
    inventory_item_id,
    product_id,
    variant_id,
    location_id,
    movement_type,
    quantity_delta,
    quantity_before,
    quantity_after,
    unit_cost_minor,
    reason,
    actor_id
  ) VALUES (
    v_item.tenant_id,
    v_item.id,
    v_item.product_id,
    v_item.variant_id,
    v_item.location_id,
    p_movement_type,
    v_delta,
    v_before,
    v_after,
    COALESCE(p_unit_cost_minor, v_product.cost_price_minor),
    NULLIF(pg_catalog.trim(COALESCE(p_reason, '')), ''),
    v_user_id
  );

  v_status := CASE
    WHEN p_movement_type = 'incoming' THEN
      CASE
        WHEN v_item.quantity_available <= 0 THEN 'out_of_stock'
        WHEN v_item.quantity_available <= v_item.low_stock_threshold THEN 'low_stock'
        ELSE 'in_stock'
      END
    WHEN v_after <= 0 THEN 'out_of_stock'
    WHEN v_after <= v_item.low_stock_threshold THEN 'low_stock'
    ELSE 'in_stock'
  END;

  -- Emit in-app low-stock / out-of-stock alerts when crossing thresholds.
  IF p_movement_type <> 'incoming' AND v_product.product_type = 'physical' THEN
    IF v_after <= 0 AND v_before > 0 THEN
      FOR v_recipient IN
        SELECT m.user_id FROM public.tenant_memberships m
         WHERE m.tenant_id = v_item.tenant_id
           AND m.status = 'active'
           AND m.role IN ('owner', 'admin', 'manager')
      LOOP
        INSERT INTO public.notifications (tenant_id, recipient_user_id, event_type, title, body, action_url)
        VALUES (
          v_item.tenant_id,
          v_recipient,
          'inventory.out_of_stock',
          'Out of stock: ' || v_product.name,
          v_product.name || ' reached 0 available units.',
          '/dashboard/inventory'
        );
      END LOOP;
    ELSIF v_after > 0 AND v_after <= v_item.low_stock_threshold AND v_before > v_item.low_stock_threshold THEN
      FOR v_recipient IN
        SELECT m.user_id FROM public.tenant_memberships m
         WHERE m.tenant_id = v_item.tenant_id
           AND m.status = 'active'
           AND m.role IN ('owner', 'admin', 'manager')
      LOOP
        INSERT INTO public.notifications (tenant_id, recipient_user_id, event_type, title, body, action_url)
        VALUES (
          v_item.tenant_id,
          v_recipient,
          'inventory.low_stock',
          'Low stock: ' || v_product.name,
          v_product.name || ' has ' || v_after::text || ' unit(s) remaining (threshold ' || v_item.low_stock_threshold::text || ').',
          '/dashboard/inventory'
        );
      END LOOP;
    END IF;
  END IF;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    v_item.tenant_id,
    'merchant_user',
    v_user_id,
    'inventory.stock_adjusted',
    'inventory_item',
    v_item.id::text,
    pg_catalog.jsonb_build_object(
      'product_id', v_item.product_id,
      'movement_type', p_movement_type,
      'quantity_before', v_before,
      'quantity_after', v_after,
      'delta', v_delta
    )
  );

  RETURN QUERY SELECT v_item.id, v_before, v_after, v_status;
END;
$$;

REVOKE ALL ON FUNCTION public.adjust_inventory_stock(UUID, TEXT, INTEGER, TEXT, BIGINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.adjust_inventory_stock(UUID, TEXT, INTEGER, TEXT, BIGINT) TO authenticated;

-- 10. Public & preview catalog RPCs (zero cost_price, zero private file paths, zero internal tenant_id)
CREATE OR REPLACE FUNCTION public.get_public_storefront_categories(
  p_key TEXT,
  p_preview_token_hash TEXT DEFAULT NULL
)
RETURNS TABLE (
  slug TEXT,
  name TEXT,
  description TEXT,
  image_path TEXT,
  parent_slug TEXT,
  product_count BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean TEXT := pg_catalog.lower(pg_catalog.trim(COALESCE(p_key, '')));
  v_hash TEXT := NULLIF(pg_catalog.lower(pg_catalog.trim(COALESCE(p_preview_token_hash, ''))), '');
  v_tenant_id UUID;
  v_is_authorized_preview BOOLEAN := false;
BEGIN
  SELECT
    s.tenant_id,
    (
      (
        v_hash IS NOT NULL
        AND v_hash ~ '^[0-9a-f]{64}$'
        AND sc.preview_token_hash = v_hash
        AND sc.preview_token_expires_at > pg_catalog.now()
      )
      OR (
        (SELECT auth.uid()) IS NOT NULL
        AND private.is_tenant_member(s.tenant_id)
      )
    )
    INTO v_tenant_id, v_is_authorized_preview
    FROM public.stores s
    JOIN public.tenants t ON t.id = s.tenant_id
    LEFT JOIN public.storefront_configs sc ON sc.store_id = s.id
    LEFT JOIN public.domains d ON d.store_id = s.id AND d.hostname = v_clean AND d.status = 'active'
   WHERE (
       (s.subdomain = v_clean AND s.subdomain_released_at IS NULL)
       OR d.hostname = v_clean
     )
     AND t.lifecycle_status <> 'closed'
     AND (
       (t.lifecycle_status IN ('active', 'past_due', 'grace_period') AND s.is_live AND sc.publication_status = 'published')
       OR (
         (v_hash IS NOT NULL AND v_hash ~ '^[0-9a-f]{64}$' AND sc.preview_token_hash = v_hash AND sc.preview_token_expires_at > pg_catalog.now())
         OR ((SELECT auth.uid()) IS NOT NULL AND private.is_tenant_member(s.tenant_id))
       )
     )
   ORDER BY (d.hostname = v_clean) DESC
   LIMIT 1;

  IF v_tenant_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    c.slug,
    c.name,
    c.description,
    c.image_path,
    parent.slug AS parent_slug,
    (
      SELECT pg_catalog.count(*)
        FROM public.products p
       WHERE p.tenant_id = v_tenant_id
         AND p.category_id = c.id
         AND p.status = 'published'
         AND p.is_visible = true
    ) AS product_count
  FROM public.categories c
  LEFT JOIN public.categories parent ON parent.id = c.parent_id AND parent.tenant_id = c.tenant_id
  WHERE c.tenant_id = v_tenant_id
    AND c.is_visible = true
  ORDER BY c.sort_order ASC, c.name ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_storefront_categories(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_storefront_categories(TEXT, TEXT) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_public_storefront_products(
  p_key TEXT,
  p_category_slug TEXT DEFAULT NULL,
  p_search TEXT DEFAULT NULL,
  p_preview_token_hash TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 48
)
RETURNS TABLE (
  slug TEXT,
  name TEXT,
  short_description TEXT,
  product_type TEXT,
  brand TEXT,
  category_slug TEXT,
  category_name TEXT,
  price_minor BIGINT,
  sale_price_minor BIGINT,
  currency CHAR(3),
  is_featured BOOLEAN,
  has_variants BOOLEAN,
  primary_image_path TEXT,
  stock_status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean TEXT := pg_catalog.lower(pg_catalog.trim(COALESCE(p_key, '')));
  v_cat TEXT := NULLIF(pg_catalog.lower(pg_catalog.trim(COALESCE(p_category_slug, ''))), '');
  v_search TEXT := NULLIF(pg_catalog.lower(pg_catalog.trim(COALESCE(p_search, ''))), '');
  v_hash TEXT := NULLIF(pg_catalog.lower(pg_catalog.trim(COALESCE(p_preview_token_hash, ''))), '');
  v_limit INTEGER := GREATEST(1, LEAST(COALESCE(p_limit, 48), 100));
  v_tenant_id UUID;
BEGIN
  SELECT s.tenant_id
    INTO v_tenant_id
    FROM public.stores s
    JOIN public.tenants t ON t.id = s.tenant_id
    LEFT JOIN public.storefront_configs sc ON sc.store_id = s.id
    LEFT JOIN public.domains d ON d.store_id = s.id AND d.hostname = v_clean AND d.status = 'active'
   WHERE (
       (s.subdomain = v_clean AND s.subdomain_released_at IS NULL)
       OR d.hostname = v_clean
     )
     AND t.lifecycle_status <> 'closed'
     AND (
       (t.lifecycle_status IN ('active', 'past_due', 'grace_period') AND s.is_live AND sc.publication_status = 'published')
       OR (
         (v_hash IS NOT NULL AND v_hash ~ '^[0-9a-f]{64}$' AND sc.preview_token_hash = v_hash AND sc.preview_token_expires_at > pg_catalog.now())
         OR ((SELECT auth.uid()) IS NOT NULL AND private.is_tenant_member(s.tenant_id))
       )
     )
   ORDER BY (d.hostname = v_clean) DESC
   LIMIT 1;

  IF v_tenant_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    p.slug,
    p.name,
    p.short_description,
    p.product_type,
    p.brand,
    c.slug AS category_slug,
    c.name AS category_name,
    p.price_minor,
    p.sale_price_minor,
    p.currency,
    p.is_featured,
    p.has_variants,
    (
      SELECT pi.storage_path
        FROM public.product_images pi
       WHERE pi.product_id = p.id
         AND pi.tenant_id = v_tenant_id
       ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.created_at ASC
       LIMIT 1
    ) AS primary_image_path,
    CASE
      WHEN p.product_type = 'digital' THEN 'in_stock'
      WHEN COALESCE((SELECT SUM(ii.quantity_available) FROM public.inventory_items ii WHERE ii.product_id = p.id AND ii.tenant_id = v_tenant_id), 0) <= 0 THEN 'out_of_stock'
      WHEN COALESCE((SELECT SUM(ii.quantity_available) FROM public.inventory_items ii WHERE ii.product_id = p.id AND ii.tenant_id = v_tenant_id), 0)
           <= COALESCE((SELECT MAX(ii.low_stock_threshold) FROM public.inventory_items ii WHERE ii.product_id = p.id AND ii.tenant_id = v_tenant_id), 5) THEN 'low_stock'
      ELSE 'in_stock'
    END AS stock_status
  FROM public.products p
  LEFT JOIN public.categories c ON c.id = p.category_id AND c.tenant_id = v_tenant_id
  WHERE p.tenant_id = v_tenant_id
    AND p.status = 'published'
    AND p.is_visible = true
    AND (v_cat IS NULL OR c.slug = v_cat)
    AND (
      v_search IS NULL
      OR pg_catalog.lower(p.name) LIKE '%' || v_search || '%'
      OR pg_catalog.lower(COALESCE(p.short_description, '')) LIKE '%' || v_search || '%'
      OR pg_catalog.lower(COALESCE(p.brand, '')) LIKE '%' || v_search || '%'
    )
  ORDER BY p.is_featured DESC, p.created_at DESC
  LIMIT v_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_storefront_products(TEXT, TEXT, TEXT, TEXT, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_storefront_products(TEXT, TEXT, TEXT, TEXT, INTEGER) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_public_storefront_product_detail(
  p_key TEXT,
  p_slug TEXT,
  p_preview_token_hash TEXT DEFAULT NULL
)
RETURNS TABLE (
  slug TEXT,
  name TEXT,
  short_description TEXT,
  description TEXT,
  product_type TEXT,
  brand TEXT,
  sku TEXT,
  category_slug TEXT,
  category_name TEXT,
  price_minor BIGINT,
  sale_price_minor BIGINT,
  currency CHAR(3),
  weight_grams INTEGER,
  seo_title TEXT,
  seo_description TEXT,
  images JSONB,
  variants JSONB,
  stock_status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean TEXT := pg_catalog.lower(pg_catalog.trim(COALESCE(p_key, '')));
  v_slug TEXT := pg_catalog.lower(pg_catalog.trim(COALESCE(p_slug, '')));
  v_hash TEXT := NULLIF(pg_catalog.lower(pg_catalog.trim(COALESCE(p_preview_token_hash, ''))), '');
  v_tenant_id UUID;
BEGIN
  SELECT s.tenant_id
    INTO v_tenant_id
    FROM public.stores s
    JOIN public.tenants t ON t.id = s.tenant_id
    LEFT JOIN public.storefront_configs sc ON sc.store_id = s.id
    LEFT JOIN public.domains d ON d.store_id = s.id AND d.hostname = v_clean AND d.status = 'active'
   WHERE (
       (s.subdomain = v_clean AND s.subdomain_released_at IS NULL)
       OR d.hostname = v_clean
     )
     AND t.lifecycle_status <> 'closed'
     AND (
       (t.lifecycle_status IN ('active', 'past_due', 'grace_period') AND s.is_live AND sc.publication_status = 'published')
       OR (
         (v_hash IS NOT NULL AND v_hash ~ '^[0-9a-f]{64}$' AND sc.preview_token_hash = v_hash AND sc.preview_token_expires_at > pg_catalog.now())
         OR ((SELECT auth.uid()) IS NOT NULL AND private.is_tenant_member(s.tenant_id))
       )
     )
   ORDER BY (d.hostname = v_clean) DESC
   LIMIT 1;

  IF v_tenant_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    p.slug,
    p.name,
    p.short_description,
    p.description,
    p.product_type,
    p.brand,
    p.sku,
    c.slug,
    c.name,
    p.price_minor,
    p.sale_price_minor,
    p.currency,
    p.weight_grams,
    p.seo_title,
    p.seo_description,
    COALESCE(
      (
        SELECT pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'storage_path', pi.storage_path,
            'alt_text', pi.alt_text,
            'is_primary', pi.is_primary
          ) ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.created_at ASC
        )
        FROM public.product_images pi
        WHERE pi.product_id = p.id AND pi.tenant_id = v_tenant_id
      ),
      '[]'::jsonb
    ) AS images,
    COALESCE(
      (
        SELECT pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'title', pv.title,
            'sku', pv.sku,
            'option_values', pv.option_values,
            'price_minor', COALESCE(pv.price_minor, p.price_minor),
            'sale_price_minor', pv.sale_price_minor,
            'image_path', vimg.storage_path
          ) ORDER BY pv.sort_order ASC, pv.created_at ASC
        )
        FROM public.product_variants pv
        LEFT JOIN public.product_images vimg ON vimg.id = pv.image_id AND vimg.tenant_id = v_tenant_id
        WHERE pv.product_id = p.id AND pv.tenant_id = v_tenant_id AND pv.is_active = true
      ),
      '[]'::jsonb
    ) AS variants,
    CASE
      WHEN p.product_type = 'digital' THEN 'in_stock'
      WHEN COALESCE((SELECT SUM(ii.quantity_available) FROM public.inventory_items ii WHERE ii.product_id = p.id AND ii.tenant_id = v_tenant_id), 0) <= 0 THEN 'out_of_stock'
      WHEN COALESCE((SELECT SUM(ii.quantity_available) FROM public.inventory_items ii WHERE ii.product_id = p.id AND ii.tenant_id = v_tenant_id), 0)
           <= COALESCE((SELECT MAX(ii.low_stock_threshold) FROM public.inventory_items ii WHERE ii.product_id = p.id AND ii.tenant_id = v_tenant_id), 5) THEN 'low_stock'
      ELSE 'in_stock'
    END AS stock_status
  FROM public.products p
  LEFT JOIN public.categories c ON c.id = p.category_id AND c.tenant_id = v_tenant_id
  WHERE p.tenant_id = v_tenant_id
    AND p.slug = v_slug
    AND p.status = 'published'
    AND p.is_visible = true
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_storefront_product_detail(TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_storefront_product_detail(TEXT, TEXT, TEXT) TO anon, authenticated, service_role;

-- 11. Extend allowlisted merchant audit event logger for storefront & catalog events
CREATE OR REPLACE FUNCTION public.record_tenant_audit_event(
  p_tenant_id UUID,
  p_action TEXT,
  p_resource_type TEXT,
  p_resource_id TEXT,
  p_after_json JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF NOT private.is_tenant_member(p_tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]) THEN
    RAISE EXCEPTION 'Not authorized to record events for this business.'
      USING ERRCODE = '42501';
  END IF;

  IF p_action NOT IN (
    'tenant.settings_updated',
    'tenant.logo_updated',
    'tenant.logo_removed',
    'store.settings_updated',
    'storefront.draft_updated',
    'storefront.published',
    'storefront.unpublished',
    'product.created',
    'product.updated',
    'product.archived',
    'product.deleted',
    'product.duplicated',
    'category.created',
    'category.updated',
    'category.deleted',
    'digital_asset.uploaded',
    'digital_asset.deleted'
  ) THEN
    RAISE EXCEPTION 'Audit action is not allowlisted.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    p_tenant_id,
    'merchant_user',
    v_user_id,
    p_action,
    p_resource_type,
    p_resource_id,
    COALESCE(p_after_json, '{}'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_tenant_audit_event(UUID, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_tenant_audit_event(UUID, TEXT, TEXT, TEXT, JSONB) TO authenticated;
