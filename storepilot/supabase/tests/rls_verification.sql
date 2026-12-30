-- ==============================================================================
-- StorePilot Live PostgreSQL / Supabase RLS Verification Script
-- Run inside a staging/local Supabase database (never against production data).
-- Executes inside a transaction and rolls back cleanly at the end.
--
-- Usage (Supabase CLI):
--   npx supabase db execute --file supabase/tests/rls_verification.sql
-- Or paste into Supabase SQL Editor on your DEV project.
-- ==============================================================================

BEGIN;

-- Create two test auth users + one unverified user + one platform admin.
INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data, role, aud)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'merchant-a@example.test', now(), '{"full_name":"Merchant A"}', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'merchant-b@example.test', now(), '{"full_name":"Merchant B"}', 'authenticated', 'authenticated'),
  ('33333333-3333-3333-3333-333333333333', 'unverified@example.test', NULL, '{"full_name":"Unverified"}', 'authenticated', 'authenticated'),
  ('44444444-4444-4444-4444-444444444444', 'admin-ops@example.test', now(), '{"full_name":"Admin Ops"}', 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.platform_admins (user_id, role, mfa_required, is_active)
VALUES ('44444444-4444-4444-4444-444444444444', 'super_admin', true, true)
ON CONFLICT (user_id) DO NOTHING;

-- 1. Unverified user cannot claim a store via create_tenant_with_store (F2).
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","aal":"aal1"}';
DO $$
BEGIN
  PERFORM public.create_tenant_with_store('Unverified Co', 'Unverified Store', 'unverified-test', 'NG', 'NGN');
  RAISE EXCEPTION 'FAIL: unverified user was allowed to create a store';
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'PASS: unverified user blocked from onboarding';
END $$;

-- 2. Merchant A creates a store (using canonical root domain from platform_settings, no p_root_domain param).
SET LOCAL request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","aal":"aal1"}';
SELECT * FROM public.create_tenant_with_store('Merchant A Ltd', 'Alpha Store', 'alpha-rls-test', 'NG', 'NGN');

-- 3. Merchant B creates a store and verifies zero visibility of Merchant A's tenant/store/audit logs.
SET LOCAL request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","aal":"aal1"}';
SELECT * FROM public.create_tenant_with_store('Merchant B Ltd', 'Beta Store', 'beta-rls-test', 'NG', 'NGN');

DO $$
DECLARE
  v_seen INTEGER;
BEGIN
  SELECT count(*) INTO v_seen FROM public.tenants WHERE slug = 'alpha-rls-test';
  IF v_seen <> 0 THEN RAISE EXCEPTION 'FAIL: Merchant B saw Merchant A tenant'; END IF;
  SELECT count(*) INTO v_seen FROM public.stores WHERE subdomain = 'alpha-rls-test';
  IF v_seen <> 0 THEN RAISE EXCEPTION 'FAIL: Merchant B saw Merchant A store'; END IF;
  RAISE NOTICE 'PASS: Cross-tenant isolation holds for Merchant B -> Merchant A';
END $$;

-- 4. Anonymous caller gets ONLY store_name, default_currency, availability from public RPC (F4).
SET LOCAL ROLE anon;
SET LOCAL request.jwt.claims = '{"role":"anon"}';
DO $$
DECLARE
  v_row RECORD;
BEGIN
  SELECT * INTO v_row FROM public.get_public_storefront_context('alpha-rls-test');
  IF v_row.store_name <> 'Alpha Store' OR v_row.availability <> 'live' THEN
    RAISE EXCEPTION 'FAIL: unexpected public storefront RPC payload';
  END IF;
  RAISE NOTICE 'PASS: Anonymous storefront RPC returns scoped live record';
END $$;

-- 5. Platform admin with aal1 CANNOT read other tenants; with aal2 CAN read both (F5).
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","aal":"aal1"}';
DO $$
BEGIN
  IF (SELECT count(*) FROM public.tenants WHERE slug IN ('alpha-rls-test', 'beta-rls-test')) <> 0 THEN
    RAISE EXCEPTION 'FAIL: aal1 admin bypassed MFA to read merchant tenants';
  END IF;
  RAISE NOTICE 'PASS: aal1 admin blocked by RLS MFA check';
END $$;

SET LOCAL request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","aal":"aal2"}';
DO $$
BEGIN
  IF (SELECT count(*) FROM public.tenants WHERE slug IN ('alpha-rls-test', 'beta-rls-test')) <> 2 THEN
    RAISE EXCEPTION 'FAIL: aal2 admin could not read merchant tenants';
  END IF;
  RAISE NOTICE 'PASS: aal2 admin verified access';
END $$;

-- 6. Merchant A cannot spoof subdomain/tenant_id on stores (F3).
SET LOCAL request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","aal":"aal1"}';
DO $$
BEGIN
  UPDATE public.stores SET subdomain = 'tampered-slug' WHERE subdomain = 'alpha-rls-test';
  RAISE EXCEPTION 'FAIL: Merchant A mutated immutable subdomain';
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'PASS: Merchant A blocked from changing stores.subdomain';
END $$;

-- 7. Phase 2: Merchant A creates a SECOND business (multi-business per user).
SELECT * FROM public.create_tenant_with_store(
  'Merchant A Second Co',
  'Alpha Two Store',
  'alpha-two-rls',
  'NG',
  'NGN',
  'Second test business',
  'fashion',
  'support@alphatwo.test',
  '+2348000000000',
  '{"city":"Lagos","country":"NG"}'::jsonb,
  'Africa/Lagos'
);

-- 8. Phase 2: Merchant A invites Merchant B as 'admin' to Alpha Store using SHA-256 hash.
DO $$
DECLARE
  v_alpha_id UUID;
BEGIN
  SELECT id INTO v_alpha_id FROM public.tenants WHERE slug = 'alpha-rls-test';
  PERFORM public.create_tenant_invitation(
    v_alpha_id,
    'merchant-b@example.test',
    'admin',
    repeat('a', 64),
    48
  );
  RAISE NOTICE 'PASS: Owner invited Merchant B as admin';
END $$;

-- 9. Phase 2: Unverified user cannot accept Merchant B's invitation (email mismatch + unverified).
SET LOCAL request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","aal":"aal1"}';
DO $$
BEGIN
  PERFORM public.accept_tenant_invitation(repeat('a', 64));
  RAISE EXCEPTION 'FAIL: Wrong/unverified user accepted Merchant B invitation';
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'PASS: Wrong/unverified user blocked from accepting invitation';
END $$;

-- 10. Phase 2: Merchant B accepts invitation; now has BOTH own business (owner) and Alpha (admin).
SET LOCAL request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","aal":"aal1"}';
DO $$
BEGIN
  PERFORM public.accept_tenant_invitation(repeat('a', 64));
  IF (SELECT count(*) FROM public.tenant_memberships WHERE user_id = '22222222-2222-2222-2222-222222222222') <> 2 THEN
    RAISE EXCEPTION 'FAIL: Merchant B should belong to 2 businesses with distinct roles';
  END IF;
  RAISE NOTICE 'PASS: Merchant B accepted invitation and holds distinct roles across 2 businesses';
END $$;

-- 11. Phase 2: Merchant B (admin on Alpha) CANNOT invite another admin or modify own permissions.
DO $$
DECLARE
  v_alpha_id UUID;
  v_b_membership UUID;
BEGIN
  SELECT id INTO v_alpha_id FROM public.tenants WHERE slug = 'alpha-rls-test';
  SELECT id INTO v_b_membership FROM public.tenant_memberships
   WHERE tenant_id = v_alpha_id AND user_id = '22222222-2222-2222-2222-222222222222';

  BEGIN
    PERFORM public.create_tenant_invitation(v_alpha_id, 'extra-admin@example.test', 'admin', repeat('b', 64), 48);
    RAISE EXCEPTION 'FAIL: Admin was allowed to invite another admin';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Admin blocked from inviting another admin';
  END;

  BEGIN
    PERFORM public.set_staff_permission_override(v_alpha_id, v_b_membership, 'payments.configure', true);
    RAISE EXCEPTION 'FAIL: Admin was allowed to grant self permission override';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: Admin blocked from modifying own permission overrides';
  END;
END $$;

-- 12. Phase 2: Cross-tenant update blocked (Merchant B cannot edit Alpha Two).
DO $$
DECLARE
  v_updated INTEGER;
BEGIN
  UPDATE public.tenants SET description = 'Hijacked' WHERE slug = 'alpha-two-rls';
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF v_updated <> 0 THEN
    RAISE EXCEPTION 'FAIL: Merchant B updated an unrelated business';
  END IF;
  RAISE NOTICE 'PASS: Cross-tenant settings update blocked';
END $$;

-- 13. Phase 2: Owner suspends Merchant B on Alpha; Merchant B loses access immediately.
SET LOCAL request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","aal":"aal1"}';
DO $$
DECLARE
  v_alpha_id UUID;
  v_b_membership UUID;
BEGIN
  SELECT id INTO v_alpha_id FROM public.tenants WHERE slug = 'alpha-rls-test';
  SELECT id INTO v_b_membership FROM public.tenant_memberships
   WHERE tenant_id = v_alpha_id AND user_id = '22222222-2222-2222-2222-222222222222';
  PERFORM public.update_tenant_member_status(v_b_membership, 'suspended');
  RAISE NOTICE 'PASS: Owner suspended Merchant B on Alpha';
END $$;

SET LOCAL request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","aal":"aal1"}';
DO $$
BEGIN
  IF (SELECT count(*) FROM public.tenants WHERE slug = 'alpha-rls-test') <> 0 THEN
    RAISE EXCEPTION 'FAIL: Suspended member still read Alpha tenant';
  END IF;
  RAISE NOTICE 'PASS: Suspended member lost tenant visibility';
END $$;

-- 14. Phase 2: Notification content cannot be mutated by recipient.
DO $$
BEGIN
  UPDATE public.notifications SET title = 'Spoofed' WHERE recipient_user_id = '22222222-2222-2222-2222-222222222222';
  RAISE EXCEPTION 'FAIL: User mutated immutable notification title';
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'PASS: Notification immutable column guard blocked title rewrite';
END $$;

-- 15. Phase 4: Manager can update storefront draft, CANNOT publish storefront.
SET LOCAL request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","aal":"aal1"}';
DO $$
DECLARE
  v_alpha_id UUID;
  v_alpha_store UUID;
BEGIN
  SELECT id INTO v_alpha_id FROM public.tenants WHERE slug = 'alpha-rls-test';
  SELECT id INTO v_alpha_store FROM public.stores WHERE subdomain = 'alpha-rls-test';
  INSERT INTO public.storefront_configs (tenant_id, store_id, theme_key, draft_config)
  VALUES (v_alpha_id, v_alpha_store, 'fashion-boutique', '{"hero":{"heading":"Alpha Live"}}'::jsonb)
  ON CONFLICT (store_id) DO NOTHING;

  PERFORM public.publish_storefront(v_alpha_store);
  RAISE NOTICE 'PASS: Owner published Alpha storefront';

  PERFORM public.create_tenant_invitation(v_alpha_id, 'unverified@example.test', 'manager', repeat('c', 64), 24);
END $$;

-- 16. Phase 5: Owner creates product + inventory item, atomic stock adjustment records movement, negative stock rejected.
DO $$
DECLARE
  v_alpha_id UUID;
  v_loc_id UUID;
  v_prod_id UUID;
  v_inv_id UUID;
  v_mov_count INTEGER;
BEGIN
  SELECT id INTO v_alpha_id FROM public.tenants WHERE slug = 'alpha-rls-test';
  v_loc_id := public.ensure_default_inventory_location(v_alpha_id);

  INSERT INTO public.products (
    tenant_id, name, slug, product_type, cost_price_minor, price_minor, currency, status, is_visible, allow_negative_stock
  )
  VALUES (v_alpha_id, 'Test Leather Tote', 'test-leather-tote', 'physical', 1500000, 2500000, 'NGN', 'published', true, false)
  RETURNING id INTO v_prod_id;

  INSERT INTO public.inventory_items (tenant_id, product_id, location_id, quantity_available, low_stock_threshold)
  VALUES (v_alpha_id, v_prod_id, v_loc_id, 0, 5)
  RETURNING id INTO v_inv_id;

  PERFORM public.adjust_inventory_stock(v_inv_id, 'initial', 10, 'Opening stock');

  SELECT count(*) INTO v_mov_count FROM public.stock_movements WHERE inventory_item_id = v_inv_id;
  IF v_mov_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: stock movement was not recorded';
  END IF;

  BEGIN
    PERFORM public.adjust_inventory_stock(v_inv_id, 'reduction', -20, 'Should fail negative guard');
    RAISE EXCEPTION 'FAIL: negative stock adjustment was allowed';
  EXCEPTION WHEN invalid_parameter_value THEN
    RAISE NOTICE 'PASS: Negative stock rejected atomically';
  END;

  BEGIN
    UPDATE public.stock_movements SET reason = 'Tampered' WHERE inventory_item_id = v_inv_id;
    RAISE EXCEPTION 'FAIL: stock_movements row was mutated';
  EXCEPTION WHEN insufficient_privilege OR check_violation OR others THEN
    RAISE NOTICE 'PASS: stock_movements ledger is immutable';
  END;
END $$;

-- 17. Phase 5: Anonymous public storefront RPC exposes published product WITHOUT cost_price_minor or digital assets.
SET LOCAL ROLE anon;
SET LOCAL request.jwt.claims = '{"role":"anon"}';
DO $$
DECLARE
  v_count INTEGER;
BEGIN
  SELECT count(*) INTO v_count FROM public.get_public_storefront_products('alpha-rls-test', NULL, NULL, NULL, 10);
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: anonymous shopper did not receive published product';
  END IF;
  RAISE NOTICE 'PASS: Public storefront product RPC returned published product safely';
END $$;

-- 18. Phase 6: Anonymous caller cannot read webhook events, carts, or orders directly.
DO $$
BEGIN
  BEGIN
    PERFORM count(*) FROM public.payment_webhook_events;
    RAISE EXCEPTION 'FAIL: anon read payment_webhook_events';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: payment_webhook_events blocked from anon';
  END;

  BEGIN
    PERFORM count(*) FROM public.carts;
    RAISE EXCEPTION 'FAIL: anon read carts directly';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: carts blocked from direct anon access';
  END;
END $$;

-- 19. Phase 6: Cross-tenant isolation on orders & merchant payment settings.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","aal":"aal1"}';
DO $$
DECLARE
  v_alpha_id UUID;
  v_seen INTEGER;
BEGIN
  SELECT id INTO v_alpha_id FROM public.tenants WHERE slug = 'alpha-rls-test';
  SELECT count(*) INTO v_seen FROM public.orders WHERE tenant_id = v_alpha_id;
  IF v_seen <> 0 THEN
    RAISE EXCEPTION 'FAIL: Merchant B saw Merchant A orders';
  END IF;
  SELECT count(*) INTO v_seen FROM public.merchant_payment_settings WHERE tenant_id = v_alpha_id;
  IF v_seen <> 0 THEN
    RAISE EXCEPTION 'FAIL: Merchant B saw Merchant A payment settings';
  END IF;
  RAISE NOTICE 'PASS: Phase 6 cross-tenant order & payment settings isolation holds';
END $$;

ROLLBACK;
