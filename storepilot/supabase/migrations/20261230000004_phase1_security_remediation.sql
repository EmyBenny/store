-- ==============================================================================
-- StorePilot Migration 0004: Phase 1 Security Remediation
-- Resolves audit findings: F2, F3, F4, F5 (DB), F6, and F11.
-- Does NOT weaken any RLS policy or introduce Phase 2 features.
-- ==============================================================================

-- Ensure trusted platform configuration keys exist even before seed.sql runs.
INSERT INTO public.platform_settings (key, value_json) VALUES
  ('canonical_root_domain', '"storepilot.com"'::jsonb),
  ('max_tenants_per_user', '5'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- ------------------------------------------------------------------------------
-- F11: Missing Constraints, Normalization & Indexes
-- ------------------------------------------------------------------------------

-- Normalize existing data defensively before adding CHECK constraints.
UPDATE public.domains
   SET hostname = pg_catalog.lower(pg_catalog.trim(hostname))
 WHERE hostname <> pg_catalog.lower(pg_catalog.trim(hostname));

UPDATE public.tenant_invitations
   SET email = pg_catalog.lower(pg_catalog.trim(email))
 WHERE email <> pg_catalog.lower(pg_catalog.trim(email));

ALTER TABLE public.domains
  ADD CONSTRAINT chk_domains_hostname_normalized
  CHECK (
    hostname = pg_catalog.lower(pg_catalog.trim(hostname))
    AND hostname ~ '^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$'
    AND hostname NOT LIKE '%..%'
  );

ALTER TABLE public.tenant_invitations
  ADD CONSTRAINT chk_tenant_invitations_email_normalized
  CHECK (
    email = pg_catalog.lower(pg_catalog.trim(email))
    AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  );

CREATE UNIQUE INDEX IF NOT EXISTS idx_tenant_invitations_unique_pending
  ON public.tenant_invitations (tenant_id, email)
  WHERE accepted_at IS NULL;

ALTER TABLE public.subscriptions
  ADD CONSTRAINT chk_subscriptions_lifecycle_chronology
  CHECK (
    (grace_ends_at IS NULL OR past_due_at IS NULL OR grace_ends_at >= past_due_at)
    AND (suspended_at IS NULL OR grace_ends_at IS NULL OR suspended_at >= grace_ends_at)
    AND (reservation_ends_at IS NULL OR suspended_at IS NULL OR reservation_ends_at >= suspended_at)
    AND (release_eligible_at IS NULL OR reservation_ends_at IS NULL OR release_eligible_at >= reservation_ends_at)
  );

CREATE INDEX IF NOT EXISTS idx_audit_logs_resource
  ON public.audit_logs (resource_type, resource_id, created_at DESC);

-- Keep tenants.lifecycle_status synchronized whenever subscriptions.status changes.
CREATE OR REPLACE FUNCTION private.sync_tenant_lifecycle_from_subscription()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
    UPDATE public.tenants
       SET lifecycle_status = NEW.status,
           status_changed_at = pg_catalog.now(),
           updated_at = pg_catalog.now()
     WHERE id = NEW.tenant_id
       AND lifecycle_status IS DISTINCT FROM NEW.status;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_subscriptions_sync_tenant_lifecycle ON public.subscriptions;
CREATE TRIGGER trg_subscriptions_sync_tenant_lifecycle
  AFTER INSERT OR UPDATE OF status ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION private.sync_tenant_lifecycle_from_subscription();

-- ------------------------------------------------------------------------------
-- F2: Advisory Lock on Reserved Subdomains & Hardened Onboarding RPC
-- ------------------------------------------------------------------------------

-- Serialize subdomain reservation checks against concurrent admin reservations.
CREATE OR REPLACE FUNCTION private.check_reserved_subdomain()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('sub:' || NEW.subdomain, 0));
  IF EXISTS (
    SELECT 1
      FROM public.reserved_subdomains r
     WHERE r.label = NEW.subdomain
       AND (r.cooldown_until IS NULL OR r.cooldown_until > pg_catalog.now())
  ) THEN
    RAISE EXCEPTION 'Subdomain "%" is reserved and cannot be used.', NEW.subdomain
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

-- Acquire matching advisory lock when admins insert/update reserved_subdomains.
CREATE OR REPLACE FUNCTION private.lock_reserved_subdomain_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('sub:' || NEW.label, 0));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reserved_subdomains_lock ON public.reserved_subdomains;
CREATE TRIGGER trg_reserved_subdomains_lock
  BEFORE INSERT OR UPDATE OF label ON public.reserved_subdomains
  FOR EACH ROW EXECUTE FUNCTION private.lock_reserved_subdomain_write();

-- Drop vulnerable overload that accepted caller-controlled p_root_domain.
DROP FUNCTION IF EXISTS public.create_tenant_with_store(TEXT, TEXT, TEXT, CHAR, CHAR, TEXT);

CREATE OR REPLACE FUNCTION public.create_tenant_with_store(
  p_business_name TEXT,
  p_store_name TEXT,
  p_subdomain TEXT,
  p_country_code CHAR(2) DEFAULT 'NG',
  p_currency CHAR(3) DEFAULT 'NGN'
)
RETURNS TABLE (
  tenant_id UUID,
  store_id UUID,
  subdomain TEXT,
  hostname TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_email_confirmed TIMESTAMPTZ;
  v_clean_business TEXT := pg_catalog.trim(COALESCE(p_business_name, ''));
  v_clean_store TEXT := pg_catalog.trim(COALESCE(p_store_name, ''));
  v_clean_sub TEXT := pg_catalog.lower(pg_catalog.trim(COALESCE(p_subdomain, '')));
  v_clean_country TEXT := pg_catalog.upper(pg_catalog.trim(COALESCE(p_country_code, 'NG')));
  v_clean_currency TEXT := pg_catalog.upper(pg_catalog.trim(COALESCE(p_currency, 'NGN')));
  v_root_domain TEXT;
  v_max_tenants INTEGER;
  v_existing_owned INTEGER;
  v_tenant_id UUID;
  v_store_id UUID;
  v_free_plan_id UUID;
  v_hostname TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  -- Require verified email address before claiming a public subdomain.
  SELECT email_confirmed_at
    INTO v_email_confirmed
    FROM auth.users
   WHERE id = v_user_id;

  IF v_email_confirmed IS NULL THEN
    RAISE EXCEPTION 'Verify your email address before creating a store.'
      USING ERRCODE = '42501';
  END IF;

  -- Validate input lengths & formats.
  IF pg_catalog.char_length(v_clean_business) NOT BETWEEN 2 AND 120 THEN
    RAISE EXCEPTION 'Business name must be between 2 and 120 characters.'
      USING ERRCODE = '22023';
  END IF;

  IF pg_catalog.char_length(v_clean_store) NOT BETWEEN 2 AND 120 THEN
    RAISE EXCEPTION 'Store name must be between 2 and 120 characters.'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_sub !~ '^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$' THEN
    RAISE EXCEPTION 'Subdomain must be 3-63 lowercase letters, numbers, or hyphens.'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_country !~ '^[A-Z]{2}$' THEN
    RAISE EXCEPTION 'Country code must be a valid 2-letter ISO code.'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_currency !~ '^[A-Z]{3}$' THEN
    RAISE EXCEPTION 'Currency code must be a valid 3-letter ISO code.'
      USING ERRCODE = '22023';
  END IF;

  -- Serialize per-user quota checks AND subdomain reservation checks.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('tenant_quota:' || v_user_id::text, 0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('sub:' || v_clean_sub, 0));

  SELECT pg_catalog.lower(pg_catalog.trim(value_json #>> '{}'))
    INTO v_root_domain
    FROM public.platform_settings
   WHERE key = 'canonical_root_domain';

  IF v_root_domain IS NULL OR v_root_domain !~ '^[a-z0-9.-]+\.[a-z]{2,}$' THEN
    RAISE EXCEPTION 'Platform canonical root domain is not properly configured.';
  END IF;

  SELECT COALESCE((value_json #>> '{}')::integer, 5)
    INTO v_max_tenants
    FROM public.platform_settings
   WHERE key = 'max_tenants_per_user';

  v_max_tenants := COALESCE(v_max_tenants, 5);

  SELECT pg_catalog.count(*)
    INTO v_existing_owned
    FROM public.tenants
   WHERE owner_user_id = v_user_id
     AND lifecycle_status <> 'closed';

  IF v_existing_owned >= v_max_tenants THEN
    RAISE EXCEPTION 'Maximum number of active stores per account reached.'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.reserved_subdomains r
     WHERE r.label = v_clean_sub
       AND (r.cooldown_until IS NULL OR r.cooldown_until > pg_catalog.now())
  ) THEN
    RAISE EXCEPTION 'This subdomain is reserved. Please choose another.'
      USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_free_plan_id
    FROM public.subscription_plans
   WHERE code = 'free' AND is_active = true
   LIMIT 1;

  IF v_free_plan_id IS NULL THEN
    RAISE EXCEPTION 'Default Free subscription plan is not configured.';
  END IF;

  INSERT INTO public.tenants (
    business_name,
    slug,
    country_code,
    base_currency,
    owner_user_id
  ) VALUES (
    v_clean_business,
    v_clean_sub,
    v_clean_country,
    v_clean_currency,
    v_user_id
  )
  RETURNING id INTO v_tenant_id;

  INSERT INTO public.tenant_memberships (tenant_id, user_id, role, status)
  VALUES (v_tenant_id, v_user_id, 'owner', 'active');

  INSERT INTO public.stores (
    tenant_id,
    name,
    subdomain,
    default_currency,
    is_live
  ) VALUES (
    v_tenant_id,
    v_clean_store,
    v_clean_sub,
    v_clean_currency,
    true
  )
  RETURNING id INTO v_store_id;

  v_hostname := v_clean_sub || '.' || v_root_domain;

  INSERT INTO public.domains (
    tenant_id,
    store_id,
    hostname,
    type,
    is_primary,
    status,
    ssl_status,
    verified_at
  ) VALUES (
    v_tenant_id,
    v_store_id,
    v_hostname,
    'subdomain',
    true,
    'active',
    'active',
    pg_catalog.now()
  );

  INSERT INTO public.subscriptions (
    tenant_id,
    plan_id,
    billing_interval,
    status,
    current_period_start
  ) VALUES (
    v_tenant_id,
    v_free_plan_id,
    'monthly',
    'active',
    pg_catalog.now()
  );

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    v_tenant_id,
    'merchant_user',
    v_user_id,
    'tenant.created',
    'tenant',
    v_tenant_id::text,
    pg_catalog.jsonb_build_object(
      'business_name', v_clean_business,
      'store_id', v_store_id,
      'subdomain', v_clean_sub,
      'currency', v_clean_currency
    )
  );

  RETURN QUERY SELECT v_tenant_id, v_store_id, v_clean_sub, v_hostname;
END;
$$;

REVOKE ALL ON FUNCTION public.create_tenant_with_store(TEXT, TEXT, TEXT, CHAR, CHAR) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_tenant_with_store(TEXT, TEXT, TEXT, CHAR, CHAR) TO authenticated;

-- ------------------------------------------------------------------------------
-- F3: RBAC Privilege Escalation & Protected-Column Guards
-- ------------------------------------------------------------------------------

-- Helper to prevent tampering with tenant_memberships ownership/identity columns.
CREATE OR REPLACE FUNCTION private.guard_tenant_membership_protected_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.role()) = 'authenticated' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
      RAISE EXCEPTION 'tenant_id cannot be modified.' USING ERRCODE = '42501';
    END IF;
    IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'user_id cannot be modified.' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tenant_memberships_guard_columns ON public.tenant_memberships;
CREATE TRIGGER trg_tenant_memberships_guard_columns
  BEFORE UPDATE ON public.tenant_memberships
  FOR EACH ROW EXECUTE FUNCTION private.guard_tenant_membership_protected_columns();

-- Replace tenant_memberships UPDATE policy:
-- - Owners can update memberships in their tenant.
-- - Admins can ONLY update manager/staff rows and CANNOT promote to owner/admin.
DROP POLICY IF EXISTS tenant_memberships_manage_non_owner ON public.tenant_memberships;
CREATE POLICY tenant_memberships_manage_non_owner
  ON public.tenant_memberships FOR UPDATE
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
    OR (
      private.is_tenant_member(tenant_id, ARRAY['admin']::public.tenant_role[])
      AND role IN ('manager', 'staff')
    )
  )
  WITH CHECK (
    private.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
    OR (
      private.is_tenant_member(tenant_id, ARRAY['admin']::public.tenant_role[])
      AND role IN ('manager', 'staff')
    )
  );

-- Restrict staff_permissions writes so admins cannot alter owner or self overrides.
DROP POLICY IF EXISTS staff_permissions_manage ON public.staff_permissions;
CREATE POLICY staff_permissions_manage
  ON public.staff_permissions FOR ALL
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
    OR (
      private.is_tenant_member(tenant_id, ARRAY['admin']::public.tenant_role[])
      AND EXISTS (
        SELECT 1
          FROM public.tenant_memberships target
         WHERE target.tenant_id = staff_permissions.tenant_id
           AND target.id = staff_permissions.membership_id
           AND target.user_id <> (SELECT auth.uid())
           AND target.role IN ('manager', 'staff')
      )
    )
  )
  WITH CHECK (
    private.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
    OR (
      private.is_tenant_member(tenant_id, ARRAY['admin']::public.tenant_role[])
      AND EXISTS (
        SELECT 1
          FROM public.tenant_memberships target
         WHERE target.tenant_id = staff_permissions.tenant_id
           AND target.id = staff_permissions.membership_id
           AND target.user_id <> (SELECT auth.uid())
           AND target.role IN ('manager', 'staff')
      )
    )
  );

-- Protect immutable stores columns against merchant tampering.
CREATE OR REPLACE FUNCTION private.guard_stores_protected_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.role()) = 'authenticated'
     AND NOT private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[])
  THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
      RAISE EXCEPTION 'Store tenant_id cannot be changed.' USING ERRCODE = '42501';
    END IF;
    IF NEW.subdomain IS DISTINCT FROM OLD.subdomain THEN
      RAISE EXCEPTION 'Store subdomain cannot be changed directly.' USING ERRCODE = '42501';
    END IF;
    IF NEW.subdomain_released_at IS DISTINCT FROM OLD.subdomain_released_at THEN
      RAISE EXCEPTION 'subdomain_released_at is managed exclusively by the platform.' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_stores_guard_protected_columns ON public.stores;
CREATE TRIGGER trg_stores_guard_protected_columns
  BEFORE UPDATE ON public.stores
  FOR EACH ROW EXECUTE FUNCTION private.guard_stores_protected_columns();

-- Harden domain insertion so merchants cannot inject fake verification/primary/provider state.
DROP POLICY IF EXISTS domains_insert_owner_or_admin ON public.domains;
CREATE POLICY domains_insert_owner_or_admin
  ON public.domains FOR INSERT
  TO authenticated
  WITH CHECK (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
    AND type = 'custom_external'
    AND status = 'draft'
    AND ssl_status = 'none'
    AND is_primary = false
    AND verified_at IS NULL
    AND hosting_provider IS NULL
    AND hosting_provider_ref IS NULL
    AND registrar_provider IS NULL
    AND registrar_ref IS NULL
    AND expires_at IS NULL
    AND auto_renew = false
    AND hostname = pg_catalog.lower(pg_catalog.trim(hostname))
  );

-- F5 (DB): Prevent authenticated sessions from turning off mfa_required on platform_admins.
CREATE OR REPLACE FUNCTION private.guard_platform_admins_mfa()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.role()) = 'authenticated' AND NEW.mfa_required = false THEN
    RAISE EXCEPTION 'mfa_required can only be modified via break-glass service_role.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_platform_admins_guard_mfa ON public.platform_admins;
CREATE TRIGGER trg_platform_admins_guard_mfa
  BEFORE INSERT OR UPDATE ON public.platform_admins
  FOR EACH ROW EXECUTE FUNCTION private.guard_platform_admins_mfa();

-- ------------------------------------------------------------------------------
-- F4: Minimize Public Storefront RPC Exposure & Hide Delinquency Status
-- ------------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.get_public_storefront_context(TEXT);

CREATE OR REPLACE FUNCTION public.get_public_storefront_context(p_key TEXT)
RETURNS TABLE (
  store_name TEXT,
  default_currency CHAR(3),
  availability TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean TEXT := pg_catalog.lower(pg_catalog.trim(COALESCE(p_key, '')));
BEGIN
  IF v_clean = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    s.name,
    s.default_currency,
    CASE
      WHEN s.is_live AND t.lifecycle_status IN ('active', 'past_due', 'grace_period')
        THEN 'live'
      ELSE 'paused'
    END AS availability
  FROM public.stores s
  JOIN public.tenants t ON t.id = s.tenant_id
  LEFT JOIN public.domains d
    ON d.store_id = s.id
   AND d.hostname = v_clean
   AND d.status = 'active'
  WHERE (
      (s.subdomain = v_clean AND s.subdomain_released_at IS NULL)
      OR d.hostname = v_clean
    )
    AND t.lifecycle_status <> 'closed'
  ORDER BY (d.hostname = v_clean) DESC
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_storefront_context(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_storefront_context(TEXT) TO anon, authenticated, service_role;

-- Internal server-only lookup for future Phase 2 catalog/order processing.
CREATE OR REPLACE FUNCTION private.get_internal_storefront_ref(p_key TEXT)
RETURNS TABLE (
  tenant_id UUID,
  store_id UUID,
  default_currency CHAR(3),
  lifecycle_status public.tenant_lifecycle,
  is_live BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean TEXT := pg_catalog.lower(pg_catalog.trim(COALESCE(p_key, '')));
BEGIN
  RETURN QUERY
  SELECT
    t.id,
    s.id,
    s.default_currency,
    t.lifecycle_status,
    s.is_live
  FROM public.stores s
  JOIN public.tenants t ON t.id = s.tenant_id
  LEFT JOIN public.domains d
    ON d.store_id = s.id
   AND d.hostname = v_clean
   AND d.status = 'active'
  WHERE (
      (s.subdomain = v_clean AND s.subdomain_released_at IS NULL)
      OR d.hostname = v_clean
    )
    AND t.lifecycle_status <> 'closed'
  ORDER BY (d.hostname = v_clean) DESC
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION private.get_internal_storefront_ref(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.get_internal_storefront_ref(TEXT) TO service_role;

-- ------------------------------------------------------------------------------
-- F6: Storage Policy Hardening (Nested Subpath, No Traversal, Private DELETE)
-- ------------------------------------------------------------------------------

DROP POLICY IF EXISTS store_public_write_tenant_member ON storage.objects;
CREATE POLICY store_public_write_tenant_member
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'store-public'
    AND name NOT LIKE '%..%'
    AND (storage.foldername(name))[2] IS NOT NULL
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.is_tenant_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'admin', 'manager']::public.tenant_role[]
    )
  );

DROP POLICY IF EXISTS store_public_delete_tenant_member ON storage.objects;
CREATE POLICY store_public_delete_tenant_member
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'store-public'
    AND name NOT LIKE '%..%'
    AND (storage.foldername(name))[2] IS NOT NULL
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.is_tenant_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'admin', 'manager']::public.tenant_role[]
    )
  );

DROP POLICY IF EXISTS store_private_read_tenant_member ON storage.objects;
CREATE POLICY store_private_read_tenant_member
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'store-private'
    AND name NOT LIKE '%..%'
    AND (storage.foldername(name))[2] IS NOT NULL
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.is_tenant_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'admin', 'manager']::public.tenant_role[]
    )
  );

DROP POLICY IF EXISTS store_private_write_tenant_member ON storage.objects;
CREATE POLICY store_private_write_tenant_member
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'store-private'
    AND name NOT LIKE '%..%'
    AND (storage.foldername(name))[2] IS NOT NULL
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.is_tenant_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'admin', 'manager']::public.tenant_role[]
    )
  );

DROP POLICY IF EXISTS store_private_delete_tenant_member ON storage.objects;
CREATE POLICY store_private_delete_tenant_member
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'store-private'
    AND name NOT LIKE '%..%'
    AND (storage.foldername(name))[2] IS NOT NULL
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.is_tenant_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'admin', 'manager']::public.tenant_role[]
    )
  );
