-- ==============================================================================
-- StorePilot Migration 0008: Phase 6 — Cart, Checkout, Orders, Paystack,
-- Shipping, Taxes, Discounts, Digital Entitlements & Webhook Idempotency
-- ==============================================================================

-- 1. Commerce Enums
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_payment_status') THEN
    CREATE TYPE public.order_payment_status AS ENUM (
      'pending', 'processing', 'paid', 'failed', 'refunded', 'partially_refunded', 'disputed'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_fulfilment_status') THEN
    CREATE TYPE public.order_fulfilment_status AS ENUM (
      'unfulfilled', 'processing', 'ready_for_collection', 'shipped', 'delivered', 'cancelled', 'returned'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'shipping_method_type') THEN
    CREATE TYPE public.shipping_method_type AS ENUM ('flat_rate', 'free', 'pickup');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'discount_type') THEN
    CREATE TYPE public.discount_type AS ENUM ('percentage', 'fixed');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'merchant_payment_mode') THEN
    CREATE TYPE public.merchant_payment_mode AS ENUM ('unconfigured', 'merchant_paystack', 'paystack_subaccount');
  END IF;
END $$;

-- 2. Merchant Store Payment Settings (STRICTLY separated from platform billing!)
-- Secrets (if merchant_paystack is used) are AES-256-GCM envelope-encrypted server-side.
CREATE TABLE IF NOT EXISTS public.merchant_payment_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'paystack' CHECK (provider IN ('paystack')),
  mode public.merchant_payment_mode NOT NULL DEFAULT 'unconfigured',
  public_key TEXT,
  encrypted_secret_key TEXT,
  encryption_key_version TEXT,
  subaccount_code TEXT,
  platform_fee_bps INTEGER NOT NULL DEFAULT 0 CHECK (platform_fee_bps >= 0 AND platform_fee_bps <= 5000),
  fee_bearer TEXT NOT NULL DEFAULT 'subaccount' CHECK (fee_bearer IN ('account', 'subaccount')),
  is_test_mode BOOLEAN NOT NULL DEFAULT true,
  is_enabled BOOLEAN NOT NULL DEFAULT false,
  verified_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, provider)
);

-- 3. Tax Settings (Merchant-configured; no claim of automatic legal compliance)
CREATE TABLE IF NOT EXISTS public.tax_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  is_enabled BOOLEAN NOT NULL DEFAULT false,
  tax_label TEXT NOT NULL DEFAULT 'VAT',
  rate_bps INTEGER NOT NULL DEFAULT 0 CHECK (rate_bps >= 0 AND rate_bps <= 5000),
  prices_include_tax BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Shipping Methods (Flat rate, free, local pickup)
CREATE TABLE IF NOT EXISTS public.shipping_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  method_type public.shipping_method_type NOT NULL DEFAULT 'flat_rate',
  zone_country_codes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  amount_minor BIGINT NOT NULL DEFAULT 0 CHECK (amount_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'NGN',
  min_order_minor BIGINT NOT NULL DEFAULT 0 CHECK (min_order_minor >= 0),
  estimated_delivery TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);

-- 5. Discount Codes
CREATE TABLE IF NOT EXISTS public.discount_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  discount_type public.discount_type NOT NULL,
  value_amount BIGINT NOT NULL CHECK (value_amount > 0),
  currency TEXT NOT NULL DEFAULT 'NGN',
  min_purchase_minor BIGINT NOT NULL DEFAULT 0 CHECK (min_purchase_minor >= 0),
  max_uses INTEGER CHECK (max_uses IS NULL OR max_uses > 0),
  used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  starts_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

-- 6. Customers (Tenant-scoped customer directory)
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  email TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  phone TEXT,
  default_address_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, email),
  UNIQUE (tenant_id, id)
);

-- 7. Shopping Carts (Strictly single-tenant scoped!)
CREATE TABLE IF NOT EXISTS public.carts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  session_token_hash TEXT,
  auth_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  currency TEXT NOT NULL DEFAULT 'NGN',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '14 days'),
  UNIQUE (tenant_id, id),
  CHECK (session_token_hash IS NOT NULL OR auth_user_id IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_carts_tenant_session
  ON public.carts (tenant_id, session_token_hash)
  WHERE session_token_hash IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_carts_tenant_user
  ON public.carts (tenant_id, auth_user_id)
  WHERE auth_user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  cart_id UUID NOT NULL,
  product_id UUID NOT NULL,
  variant_id UUID,
  quantity INTEGER NOT NULL CHECK (quantity > 0 AND quantity <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, cart_id) REFERENCES public.carts(tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, product_id) REFERENCES public.products(tenant_id, id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cart_items_unique
  ON public.cart_items (cart_id, product_id, COALESCE(variant_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- 8. Orders
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  customer_id UUID,
  auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  order_number TEXT NOT NULL,
  lookup_token_hash TEXT NOT NULL,
  idempotency_key TEXT,
  customer_email TEXT NOT NULL,
  customer_first_name TEXT NOT NULL,
  customer_last_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  shipping_address_json JSONB NOT NULL,
  billing_address_json JSONB,
  delivery_instructions TEXT,
  shipping_method_id UUID,
  shipping_method_name TEXT NOT NULL,
  discount_code TEXT,
  currency TEXT NOT NULL,
  subtotal_minor BIGINT NOT NULL CHECK (subtotal_minor >= 0),
  discount_minor BIGINT NOT NULL DEFAULT 0 CHECK (discount_minor >= 0),
  shipping_minor BIGINT NOT NULL DEFAULT 0 CHECK (shipping_minor >= 0),
  tax_minor BIGINT NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
  total_minor BIGINT NOT NULL CHECK (total_minor >= 0),
  refunded_minor BIGINT NOT NULL DEFAULT 0 CHECK (refunded_minor >= 0),
  payment_status public.order_payment_status NOT NULL DEFAULT 'pending',
  fulfilment_status public.order_fulfilment_status NOT NULL DEFAULT 'unfulfilled',
  tracking_carrier TEXT,
  tracking_number TEXT,
  tracking_url TEXT,
  internal_notes TEXT,
  reservation_expires_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, order_number),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, customer_id) REFERENCES public.customers(tenant_id, id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_tenant_idempotency
  ON public.orders (tenant_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_tenant_created ON public.orders (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_tenant_payment ON public.orders (tenant_id, payment_status);
CREATE INDEX IF NOT EXISTS idx_orders_tenant_fulfilment ON public.orders (tenant_id, fulfilment_status);

-- 9. Order Items (Immutable historical snapshot!)
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL,
  product_id UUID,
  variant_id UUID,
  product_type TEXT NOT NULL CHECK (product_type IN ('physical', 'digital')),
  product_name_snapshot TEXT NOT NULL,
  variant_title_snapshot TEXT,
  sku_snapshot TEXT,
  image_path_snapshot TEXT,
  unit_price_minor BIGINT NOT NULL CHECK (unit_price_minor >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  line_total_minor BIGINT NOT NULL CHECK (line_total_minor >= 0),
  digital_download_limit INTEGER,
  digital_expiry_days INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, order_id) REFERENCES public.orders(tenant_id, id) ON DELETE CASCADE
);

-- 10. Order Timeline Events (Append-only)
CREATE TABLE IF NOT EXISTS public.order_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL,
  event_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  actor_type TEXT NOT NULL DEFAULT 'system',
  actor_id UUID,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, order_id) REFERENCES public.orders(tenant_id, id) ON DELETE CASCADE
);

-- 11. Payments History (NEVER stores PAN/CVV/PIN)
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL,
  provider TEXT NOT NULL DEFAULT 'paystack',
  provider_reference TEXT NOT NULL UNIQUE,
  provider_transaction_id TEXT,
  access_code TEXT,
  payment_mode public.merchant_payment_mode NOT NULL DEFAULT 'merchant_paystack',
  amount_minor BIGINT NOT NULL CHECK (amount_minor >= 0),
  fees_minor BIGINT,
  refunded_minor BIGINT NOT NULL DEFAULT 0 CHECK (refunded_minor >= 0),
  currency TEXT NOT NULL,
  status public.order_payment_status NOT NULL DEFAULT 'pending',
  channel TEXT,
  gateway_summary TEXT,
  paid_at TIMESTAMPTZ,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, order_id) REFERENCES public.orders(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.payment_refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL,
  payment_id UUID NOT NULL,
  provider_refund_ref TEXT NOT NULL UNIQUE,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processed', 'failed')),
  initiated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, order_id) REFERENCES public.orders(tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, payment_id) REFERENCES public.payments(tenant_id, id) ON DELETE CASCADE
);

-- 12. Payment Webhook Event Deduplication (Idempotency)
CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL,
  dedupe_key TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  reference TEXT,
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  signature_valid BOOLEAN NOT NULL DEFAULT false,
  processing_status TEXT NOT NULL DEFAULT 'received' CHECK (processing_status IN ('received', 'processed', 'ignored', 'failed')),
  error_summary TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ
);

-- 13. Digital Download Entitlements (Granted ONLY after verified payment)
CREATE TABLE IF NOT EXISTS public.digital_entitlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL,
  order_item_id UUID NOT NULL REFERENCES public.order_items(id) ON DELETE CASCADE,
  product_id UUID NOT NULL,
  digital_asset_id UUID NOT NULL REFERENCES public.digital_assets(id) ON DELETE CASCADE,
  access_token_hash TEXT NOT NULL UNIQUE,
  download_count INTEGER NOT NULL DEFAULT 0 CHECK (download_count >= 0),
  download_limit INTEGER,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, order_id) REFERENCES public.orders(tenant_id, id) ON DELETE CASCADE
);

-- 14. Inventory Reservations (Tracks exact active holds per order)
CREATE TABLE IF NOT EXISTS public.inventory_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL,
  inventory_item_id UUID NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  status TEXT NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'committed', 'released')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, order_id) REFERENCES public.orders(tenant_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_inv_res_order ON public.inventory_reservations (order_id, status);
CREATE INDEX IF NOT EXISTS idx_inv_res_expiry ON public.inventory_reservations (expires_at) WHERE status = 'reserved';

-- ==============================================================================
-- Enable + Force Row Level Security on every Phase 6 table
-- ==============================================================================
ALTER TABLE public.merchant_payment_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.merchant_payment_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.tax_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.shipping_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipping_methods FORCE ROW LEVEL SECURITY;
ALTER TABLE public.discount_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discount_codes FORCE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers FORCE ROW LEVEL SECURITY;
ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carts FORCE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items FORCE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders FORCE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items FORCE ROW LEVEL SECURITY;
ALTER TABLE public.order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.payment_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_refunds FORCE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.digital_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.digital_entitlements FORCE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_reservations FORCE ROW LEVEL SECURITY;

-- Tenant-member read/write RLS policies (using private.is_tenant_member from migration 0003)
CREATE POLICY payment_settings_owner_admin_select ON public.merchant_payment_settings
  FOR SELECT TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner','admin']::public.tenant_role[]));

CREATE POLICY payment_settings_owner_admin_write ON public.merchant_payment_settings
  FOR ALL TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner','admin']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner','admin']::public.tenant_role[]));

CREATE POLICY tax_settings_member_select ON public.tax_settings
  FOR SELECT TO authenticated USING (private.is_tenant_member(tenant_id));
CREATE POLICY tax_settings_owner_admin_write ON public.tax_settings
  FOR ALL TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner','admin']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner','admin']::public.tenant_role[]));

CREATE POLICY shipping_methods_member_select ON public.shipping_methods
  FOR SELECT TO authenticated USING (private.is_tenant_member(tenant_id));
CREATE POLICY shipping_methods_manage_write ON public.shipping_methods
  FOR ALL TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner','admin','manager']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner','admin','manager']::public.tenant_role[]));

CREATE POLICY discount_codes_member_select ON public.discount_codes
  FOR SELECT TO authenticated USING (private.is_tenant_member(tenant_id));
CREATE POLICY discount_codes_manage_write ON public.discount_codes
  FOR ALL TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner','admin','manager']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner','admin','manager']::public.tenant_role[]));

CREATE POLICY customers_member_select ON public.customers
  FOR SELECT TO authenticated USING (private.is_tenant_member(tenant_id));

CREATE POLICY orders_member_select ON public.orders
  FOR SELECT TO authenticated
  USING (private.is_tenant_member(tenant_id) OR auth_user_id = (SELECT auth.uid()));

CREATE POLICY order_items_member_select ON public.order_items
  FOR SELECT TO authenticated
  USING (
    private.is_tenant_member(tenant_id)
    OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.auth_user_id = (SELECT auth.uid()))
  );

CREATE POLICY order_events_member_select ON public.order_events
  FOR SELECT TO authenticated USING (private.is_tenant_member(tenant_id));

CREATE POLICY payments_member_select ON public.payments
  FOR SELECT TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner','admin','manager']::public.tenant_role[]));

CREATE POLICY refunds_member_select ON public.payment_refunds
  FOR SELECT TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner','admin','manager']::public.tenant_role[]));

CREATE POLICY digital_entitlements_select ON public.digital_entitlements
  FOR SELECT TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner','admin','manager']::public.tenant_role[])
    OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.auth_user_id = (SELECT auth.uid()))
  );

CREATE POLICY inventory_reservations_member_select ON public.inventory_reservations
  FOR SELECT TO authenticated USING (private.is_tenant_member(tenant_id));

-- Explicit immutability on order_items and order_events
REVOKE UPDATE, DELETE, TRUNCATE ON public.order_items FROM anon, authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON public.order_events FROM anon, authenticated;
-- Webhook events table is strictly service-role only (no direct anon/authenticated access)
REVOKE ALL ON public.payment_webhook_events FROM anon, authenticated;
-- Carts and Cart items are strictly mutated via server-validated routes/RPCs
REVOKE ALL ON public.carts FROM anon, authenticated;
REVOKE ALL ON public.cart_items FROM anon, authenticated;

-- ==============================================================================
-- Atomic Transaction RPCs (SECURITY DEFINER, locked search_path = '')
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.commit_verified_order_payment(
  p_order_id UUID,
  p_provider_reference TEXT,
  p_provider_transaction_id TEXT,
  p_amount_minor BIGINT,
  p_currency TEXT,
  p_fees_minor BIGINT,
  p_channel TEXT,
  p_paid_at TIMESTAMPTZ,
  p_gateway_summary TEXT
)
RETURNS TABLE (
  already_paid BOOLEAN,
  order_number TEXT,
  payment_status public.order_payment_status
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_payment public.payments%ROWTYPE;
  v_res RECORD;
  v_item RECORD;
  v_asset RECORD;
  v_inv_before INTEGER;
  v_inv_after INTEGER;
  v_member RECORD;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_payment
  FROM public.payments
  WHERE order_id = p_order_id AND provider_reference = p_provider_reference
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment reference mismatch' USING ERRCODE = '22023';
  END IF;

  -- Idempotency: duplicate callback or webhook reports success -> return cleanly without double deduction!
  IF v_order.payment_status = 'paid' OR v_payment.status = 'paid' THEN
    RETURN QUERY SELECT true, v_order.order_number, v_order.payment_status;
    RETURN;
  END IF;

  -- Strict amount & currency validation
  IF p_amount_minor <> v_order.total_minor OR upper(p_currency) <> upper(v_order.currency) THEN
    RAISE EXCEPTION 'Amount or currency mismatch on verified payment' USING ERRCODE = '22023';
  END IF;

  UPDATE public.payments
  SET
    status = 'paid',
    provider_transaction_id = COALESCE(p_provider_transaction_id, provider_transaction_id),
    fees_minor = p_fees_minor,
    channel = p_channel,
    gateway_summary = p_gateway_summary,
    paid_at = COALESCE(p_paid_at, now()),
    verified_at = now(),
    updated_at = now()
  WHERE id = v_payment.id;

  UPDATE public.orders
  SET
    payment_status = 'paid',
    paid_at = COALESCE(p_paid_at, now()),
    reservation_expires_at = NULL,
    updated_at = now()
  WHERE id = v_order.id;

  -- Commit reserved inventory atomically & write immutable stock_movements ledger
  FOR v_res IN
    SELECT * FROM public.inventory_reservations
    WHERE order_id = v_order.id AND status = 'reserved'
    FOR UPDATE
  LOOP
    SELECT quantity_available INTO v_inv_before
    FROM public.inventory_items
    WHERE id = v_res.inventory_item_id
    FOR UPDATE;

    v_inv_after := GREATEST(0, COALESCE(v_inv_before, 0) - v_res.quantity);

    UPDATE public.inventory_items
    SET
      quantity_reserved = GREATEST(0, quantity_reserved - v_res.quantity),
      quantity_available = v_inv_after,
      updated_at = now()
    WHERE id = v_res.inventory_item_id;

    UPDATE public.inventory_reservations
    SET status = 'committed', updated_at = now()
    WHERE id = v_res.id;

    INSERT INTO public.stock_movements (
      tenant_id, inventory_item_id, product_id, variant_id, location_id, movement_type,
      quantity_delta, quantity_before, quantity_after, reason
    )
    SELECT
      v_res.tenant_id,
      ii.id,
      ii.product_id,
      ii.variant_id,
      ii.location_id,
      'sale',
      -v_res.quantity,
      COALESCE(v_inv_before, 0),
      v_inv_after,
      'Verified payment for order ' || v_order.order_number
    FROM public.inventory_items ii
    WHERE ii.id = v_res.inventory_item_id;
  END LOOP;

  -- Grant digital download entitlements strictly AFTER verified payment
  FOR v_item IN
    SELECT * FROM public.order_items
    WHERE order_id = v_order.id AND product_type = 'digital' AND product_id IS NOT NULL
  LOOP
    FOR v_asset IN
      SELECT id, download_limit, expiry_days
      FROM public.digital_assets
      WHERE product_id = v_item.product_id AND tenant_id = v_order.tenant_id
    LOOP
      INSERT INTO public.digital_entitlements (
        tenant_id, order_id, order_item_id, product_id, digital_asset_id,
        access_token_hash, download_limit, expires_at
      )
      VALUES (
        v_order.tenant_id,
        v_order.id,
        v_item.id,
        v_item.product_id,
        v_asset.id,
        encode(extensions.digest(v_order.id::text || ':' || v_asset.id::text || ':' || gen_random_uuid()::text, 'sha256'), 'hex'),
        COALESCE(v_item.digital_download_limit, v_asset.download_limit),
        CASE
          WHEN COALESCE(v_item.digital_expiry_days, v_asset.expiry_days) IS NOT NULL
          THEN now() + make_interval(days => COALESCE(v_item.digital_expiry_days, v_asset.expiry_days))
          ELSE NULL
        END
      );
    END LOOP;
  END LOOP;

  INSERT INTO public.order_events (tenant_id, order_id, event_type, summary, actor_type, metadata_json)
  VALUES (
    v_order.tenant_id,
    v_order.id,
    'payment.confirmed',
    'Payment verified (' || p_provider_reference || ')',
    'system',
    jsonb_build_object('amount_minor', p_amount_minor, 'currency', p_currency, 'channel', p_channel)
  );

  -- In-app notifications for owners/admins/managers
  FOR v_member IN
    SELECT user_id FROM public.tenant_memberships
    WHERE tenant_id = v_order.tenant_id
      AND status = 'active'
      AND role IN ('owner', 'admin', 'manager')
  LOOP
    INSERT INTO public.notifications (tenant_id, recipient_user_id, event_type, title, body, action_url)
    VALUES (
      v_order.tenant_id,
      v_member.user_id,
      'order.paid',
      'New paid order ' || v_order.order_number,
      'Verified payment received from ' || v_order.customer_first_name || ' ' || v_order.customer_last_name || '.',
      '/dashboard/orders/' || v_order.id::text
    );
  END LOOP;

  INSERT INTO public.audit_logs (tenant_id, actor_type, action, resource_type, resource_id, after_json)
  VALUES (
    v_order.tenant_id,
    'system',
    'payment.confirmed',
    'order',
    v_order.id::text,
    jsonb_build_object('order_number', v_order.order_number, 'reference', p_provider_reference, 'amount_minor', p_amount_minor)
  );

  RETURN QUERY SELECT false, v_order.order_number, 'paid'::public.order_payment_status;
END $$;

REVOKE ALL ON FUNCTION public.commit_verified_order_payment(UUID, TEXT, TEXT, BIGINT, TEXT, BIGINT, TEXT, TIMESTAMPTZ, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.commit_verified_order_payment(UUID, TEXT, TEXT, BIGINT, TEXT, BIGINT, TEXT, TIMESTAMPTZ, TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.release_order_reservation(
  p_order_id UUID,
  p_reason TEXT DEFAULT 'Reservation expired or payment failed'
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_res RECORD;
  v_released INTEGER := 0;
BEGIN
  FOR v_res IN
    SELECT * FROM public.inventory_reservations
    WHERE order_id = p_order_id AND status = 'reserved'
    FOR UPDATE
  LOOP
    UPDATE public.inventory_items
    SET
      quantity_reserved = GREATEST(0, quantity_reserved - v_res.quantity),
      updated_at = now()
    WHERE id = v_res.inventory_item_id;

    UPDATE public.inventory_reservations
    SET status = 'released', updated_at = now()
    WHERE id = v_res.id;

    v_released := v_released + 1;
  END LOOP;

  IF v_released > 0 THEN
    INSERT INTO public.order_events (tenant_id, order_id, event_type, summary, actor_type)
    SELECT tenant_id, id, 'inventory.released', p_reason, 'system'
    FROM public.orders WHERE id = p_order_id;
  END IF;

  RETURN v_released;
END $$;

REVOKE ALL ON FUNCTION public.release_order_reservation(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_order_reservation(UUID, TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.release_expired_order_reservations()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order RECORD;
  v_count INTEGER := 0;
BEGIN
  FOR v_order IN
    SELECT id FROM public.orders
    WHERE payment_status IN ('pending', 'processing')
      AND reservation_expires_at IS NOT NULL
      AND reservation_expires_at < now()
    FOR UPDATE SKIP LOCKED
  LOOP
    PERFORM public.release_order_reservation(v_order.id, 'Checkout reservation expired');
    UPDATE public.orders
    SET payment_status = 'failed', fulfilment_status = 'cancelled', updated_at = now()
    WHERE id = v_order.id;
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END $$;

REVOKE ALL ON FUNCTION public.release_expired_order_reservations() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_expired_order_reservations() TO service_role;

CREATE OR REPLACE FUNCTION public.reserve_inventory_for_order(
  p_tenant_id UUID,
  p_order_id UUID,
  p_product_id UUID,
  p_variant_id UUID,
  p_quantity INTEGER,
  p_expires_at TIMESTAMPTZ
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_inv RECORD;
  v_free INTEGER;
BEGIN
  SELECT ii.id, ii.quantity_available, ii.quantity_reserved, p.allow_negative_stock, p.product_type
  INTO v_inv
  FROM public.inventory_items ii
  JOIN public.products p ON p.id = ii.product_id AND p.tenant_id = ii.tenant_id
  WHERE ii.tenant_id = p_tenant_id
    AND ii.product_id = p_product_id
    AND (
      (p_variant_id IS NULL AND ii.variant_id IS NULL)
      OR ii.variant_id = p_variant_id
    )
  ORDER BY ii.updated_at ASC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    -- Digital products do not need physical stock reservation
    IF EXISTS (
      SELECT 1 FROM public.products
      WHERE id = p_product_id AND tenant_id = p_tenant_id AND product_type = 'digital'
    ) THEN
      RETURN true;
    END IF;
    RETURN false;
  END IF;

  IF v_inv.product_type = 'digital' THEN
    RETURN true;
  END IF;

  v_free := COALESCE(v_inv.quantity_available, 0) - COALESCE(v_inv.quantity_reserved, 0);
  IF v_free < p_quantity AND NOT v_inv.allow_negative_stock THEN
    RETURN false;
  END IF;

  UPDATE public.inventory_items
  SET quantity_reserved = quantity_reserved + p_quantity, updated_at = now()
  WHERE id = v_inv.id;

  INSERT INTO public.inventory_reservations (
    tenant_id, order_id, inventory_item_id, quantity, status, expires_at
  )
  VALUES (
    p_tenant_id, p_order_id, v_inv.id, p_quantity, 'reserved', p_expires_at
  );

  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.reserve_inventory_for_order(UUID, UUID, UUID, UUID, INTEGER, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_inventory_for_order(UUID, UUID, UUID, UUID, INTEGER, TIMESTAMPTZ) TO service_role;

CREATE OR REPLACE FUNCTION public.get_guest_order_by_lookup(
  p_order_number TEXT,
  p_lookup_token_hash TEXT
)
RETURNS TABLE (
  order_number TEXT,
  currency TEXT,
  subtotal_minor BIGINT,
  discount_minor BIGINT,
  shipping_minor BIGINT,
  tax_minor BIGINT,
  total_minor BIGINT,
  payment_status public.order_payment_status,
  fulfilment_status public.order_fulfilment_status,
  shipping_method_name TEXT,
  shipping_address_json JSONB,
  tracking_carrier TEXT,
  tracking_number TEXT,
  tracking_url TEXT,
  customer_first_name TEXT,
  created_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  items JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN QUERY
  SELECT
    o.order_number,
    o.currency,
    o.subtotal_minor,
    o.discount_minor,
    o.shipping_minor,
    o.tax_minor,
    o.total_minor,
    o.payment_status,
    o.fulfilment_status,
    o.shipping_method_name,
    o.shipping_address_json,
    o.tracking_carrier,
    o.tracking_number,
    o.tracking_url,
    o.customer_first_name,
    o.created_at,
    o.paid_at,
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'product_name', oi.product_name_snapshot,
        'variant_title', oi.variant_title_snapshot,
        'product_type', oi.product_type,
        'image_path', oi.image_path_snapshot,
        'unit_price_minor', oi.unit_price_minor::text,
        'quantity', oi.quantity,
        'line_total_minor', oi.line_total_minor::text
      ))
      FROM public.order_items oi
      WHERE oi.order_id = o.id
    ), '[]'::jsonb)
  FROM public.orders o
  WHERE upper(o.order_number) = upper(p_order_number)
    AND o.lookup_token_hash = p_lookup_token_hash
  LIMIT 1;
END $$;

GRANT EXECUTE ON FUNCTION public.get_guest_order_by_lookup(TEXT, TEXT) TO anon, authenticated, service_role;

-- Update Phase 6 event allowlist in record_tenant_audit_event
CREATE OR REPLACE FUNCTION public.record_tenant_audit_event(
  p_tenant_id UUID,
  p_action TEXT,
  p_resource_type TEXT,
  p_resource_id TEXT DEFAULT NULL,
  p_after_json JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  IF NOT private.is_tenant_member(p_tenant_id) THEN
    RAISE EXCEPTION 'Not authorized for this tenant' USING ERRCODE = '42501';
  END IF;

  IF p_action NOT IN (
    'business.updated',
    'store.updated',
    'storefront.draft_updated',
    'storefront.published',
    'storefront.unpublished',
    'category.created',
    'category.updated',
    'category.deleted',
    'product.created',
    'product.updated',
    'product.archived',
    'product.duplicated',
    'product.deleted',
    'inventory.adjusted',
    'digital_asset.uploaded',
    'digital_asset.deleted',
    'order.created',
    'order.updated',
    'order.cancelled',
    'order.fulfilled',
    'payment.settings_updated',
    'payment.refund_initiated',
    'shipping.method_saved',
    'discount.saved',
    'tax.settings_updated'
  ) THEN
    RAISE EXCEPTION 'Unsupported audit action' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.audit_logs (
    tenant_id, actor_type, actor_id, action, resource_type, resource_id, after_json
  )
  VALUES (
    p_tenant_id, 'merchant_user', auth.uid(), p_action, p_resource_type, p_resource_id, COALESCE(p_after_json, '{}'::jsonb)
  );
END $$;
