-- ==============================================================================
-- StorePilot Migration 0005: Phase 2 Multi-Tenant Business Management & Team
-- Preserves all Phase 1 RLS protections and migration 0004 security hardening.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Extend public.tenants with independent business profile & settings columns
-- ------------------------------------------------------------------------------

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS description TEXT
    CHECK (description IS NULL OR pg_catalog.char_length(description) <= 500),
  ADD COLUMN IF NOT EXISTS category TEXT
    CHECK (category IS NULL OR pg_catalog.char_length(category) <= 80),
  ADD COLUMN IF NOT EXISTS logo_path TEXT
    CHECK (
      logo_path IS NULL
      OR (
        pg_catalog.char_length(logo_path) <= 255
        AND logo_path NOT LIKE '%..%'
      )
    ),
  ADD COLUMN IF NOT EXISTS contact_phone TEXT
    CHECK (contact_phone IS NULL OR pg_catalog.char_length(contact_phone) <= 40),
  ADD COLUMN IF NOT EXISTS address_json JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (pg_catalog.jsonb_typeof(address_json) = 'object'),
  ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'Africa/Lagos'
    CHECK (pg_catalog.char_length(timezone) BETWEEN 3 AND 64),
  ADD COLUMN IF NOT EXISTS preferences_json JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (pg_catalog.jsonb_typeof(preferences_json) = 'object');

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'chk_tenants_support_email_format'
       AND conrelid = 'public.tenants'::regclass
  ) THEN
    ALTER TABLE public.tenants
      ADD CONSTRAINT chk_tenants_support_email_format
      CHECK (
        support_email IS NULL
        OR (
          support_email = pg_catalog.lower(pg_catalog.trim(support_email))
          AND support_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
        )
      );
  END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. Extend public.tenant_invitations with explicit lifecycle status
-- ------------------------------------------------------------------------------

ALTER TABLE public.tenant_invitations
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'rejected', 'revoked', 'expired')),
  ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revoked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS accepted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- Backfill existing accepted invitations defensively.
UPDATE public.tenant_invitations
   SET status = 'accepted'
 WHERE accepted_at IS NOT NULL
   AND status = 'pending';

-- Replace partial unique index so revoked/rejected/expired invites can be re-sent cleanly.
DROP INDEX IF EXISTS public.idx_tenant_invitations_unique_pending;
CREATE UNIQUE INDEX idx_tenant_invitations_unique_pending
  ON public.tenant_invitations (tenant_id, email)
  WHERE status = 'pending' AND accepted_at IS NULL;

-- Tighten invitation insert policy so admins cannot invite other admins.
DROP POLICY IF EXISTS tenant_invitations_manage ON public.tenant_invitations;
CREATE POLICY tenant_invitations_manage
  ON public.tenant_invitations FOR INSERT
  TO authenticated
  WITH CHECK (
    role <> 'owner'
    AND (
      private.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
      OR (
        private.is_tenant_member(tenant_id, ARRAY['admin']::public.tenant_role[])
        AND role IN ('manager', 'staff')
      )
    )
  );

-- ------------------------------------------------------------------------------
-- 3. Real tenant/user notifications table (read/mark-read own rows only)
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
  recipient_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type ~ '^[a-z][a-z0-9._-]{2,64}$'),
  title TEXT NOT NULL CHECK (pg_catalog.char_length(title) BETWEEN 2 AND 160),
  body TEXT CHECK (body IS NULL OR pg_catalog.char_length(body) <= 500),
  action_url TEXT CHECK (
    action_url IS NULL
    OR (action_url LIKE '/%' AND action_url NOT LIKE '//%')
  ),
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created
  ON public.notifications (recipient_user_id, read_at, created_at DESC);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notifications_select_self ON public.notifications;
CREATE POLICY notifications_select_self
  ON public.notifications FOR SELECT
  TO authenticated
  USING (recipient_user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS notifications_update_self_read ON public.notifications;
CREATE POLICY notifications_update_self_read
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (recipient_user_id = (SELECT auth.uid()))
  WITH CHECK (recipient_user_id = (SELECT auth.uid()));

-- Prevent recipients from mutating notification content or recipient fields.
CREATE OR REPLACE FUNCTION private.guard_notification_immutable_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.role()) = 'authenticated' THEN
    IF NEW.recipient_user_id IS DISTINCT FROM OLD.recipient_user_id
       OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.event_type IS DISTINCT FROM OLD.event_type
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.body IS DISTINCT FROM OLD.body
       OR NEW.action_url IS DISTINCT FROM OLD.action_url
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
      RAISE EXCEPTION 'Only read_at can be updated on notifications.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notifications_guard_columns ON public.notifications;
CREATE TRIGGER trg_notifications_guard_columns
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION private.guard_notification_immutable_columns();

-- ------------------------------------------------------------------------------
-- 4. Enhanced atomic onboarding RPC (preserves all Phase 1 security checks)
-- ------------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.create_tenant_with_store(TEXT, TEXT, TEXT, CHAR, CHAR);

CREATE OR REPLACE FUNCTION public.create_tenant_with_store(
  p_business_name TEXT,
  p_store_name TEXT,
  p_subdomain TEXT,
  p_country_code CHAR(2) DEFAULT 'NG',
  p_currency CHAR(3) DEFAULT 'NGN',
  p_description TEXT DEFAULT NULL,
  p_category TEXT DEFAULT NULL,
  p_support_email TEXT DEFAULT NULL,
  p_contact_phone TEXT DEFAULT NULL,
  p_address_json JSONB DEFAULT '{}'::jsonb,
  p_timezone TEXT DEFAULT 'Africa/Lagos'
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
  v_clean_description TEXT := NULLIF(pg_catalog.trim(COALESCE(p_description, '')), '');
  v_clean_category TEXT := NULLIF(pg_catalog.trim(COALESCE(p_category, '')), '');
  v_clean_email TEXT := NULLIF(pg_catalog.lower(pg_catalog.trim(COALESCE(p_support_email, ''))), '');
  v_clean_phone TEXT := NULLIF(pg_catalog.trim(COALESCE(p_contact_phone, '')), '');
  v_clean_timezone TEXT := COALESCE(NULLIF(pg_catalog.trim(COALESCE(p_timezone, '')), ''), 'Africa/Lagos');
  v_clean_address JSONB := COALESCE(p_address_json, '{}'::jsonb);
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

  IF v_clean_description IS NOT NULL AND pg_catalog.char_length(v_clean_description) > 500 THEN
    RAISE EXCEPTION 'Business description must be 500 characters or fewer.'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_category IS NOT NULL AND pg_catalog.char_length(v_clean_category) > 80 THEN
    RAISE EXCEPTION 'Business category must be 80 characters or fewer.'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_email IS NOT NULL AND v_clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Support email address is not valid.'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_phone IS NOT NULL AND pg_catalog.char_length(v_clean_phone) > 40 THEN
    RAISE EXCEPTION 'Contact phone must be 40 characters or fewer.'
      USING ERRCODE = '22023';
  END IF;

  IF pg_catalog.jsonb_typeof(v_clean_address) <> 'object' THEN
    RAISE EXCEPTION 'Address must be a JSON object.'
      USING ERRCODE = '22023';
  END IF;

  IF pg_catalog.char_length(v_clean_timezone) NOT BETWEEN 3 AND 64 THEN
    RAISE EXCEPTION 'Timezone value is not valid.'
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
    owner_user_id,
    description,
    category,
    support_email,
    contact_phone,
    address_json,
    timezone
  ) VALUES (
    v_clean_business,
    v_clean_sub,
    v_clean_country,
    v_clean_currency,
    v_user_id,
    v_clean_description,
    v_clean_category,
    v_clean_email,
    v_clean_phone,
    v_clean_address,
    v_clean_timezone
  )
  RETURNING id INTO v_tenant_id;

  INSERT INTO public.tenant_memberships (tenant_id, user_id, role, status)
  VALUES (v_tenant_id, v_user_id, 'owner', 'active');

  INSERT INTO public.stores (
    tenant_id,
    name,
    subdomain,
    default_currency,
    timezone,
    contact_email,
    contact_phone,
    is_live
  ) VALUES (
    v_tenant_id,
    v_clean_store,
    v_clean_sub,
    v_clean_currency,
    v_clean_timezone,
    v_clean_email,
    v_clean_phone,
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
      'currency', v_clean_currency,
      'category', v_clean_category
    )
  );

  INSERT INTO public.notifications (
    tenant_id,
    recipient_user_id,
    event_type,
    title,
    body,
    action_url
  ) VALUES (
    v_tenant_id,
    v_user_id,
    'tenant.created',
    'Business workspace created',
    v_clean_business || ' is ready. Complete your business profile and invite your team.',
    '/dashboard/settings'
  );

  RETURN QUERY SELECT v_tenant_id, v_store_id, v_clean_sub, v_hostname;
END;
$$;

REVOKE ALL ON FUNCTION public.create_tenant_with_store(TEXT, TEXT, TEXT, CHAR, CHAR, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_tenant_with_store(TEXT, TEXT, TEXT, CHAR, CHAR, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- 5. Atomic team invitation RPCs (SHA-256 token hash only; email match enforced)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.create_tenant_invitation(
  p_tenant_id UUID,
  p_email TEXT,
  p_role public.tenant_role,
  p_token_hash TEXT,
  p_expires_in_hours INTEGER DEFAULT 168
)
RETURNS TABLE (
  invitation_id UUID,
  email TEXT,
  role public.tenant_role,
  expires_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_actor_role public.tenant_role;
  v_clean_email TEXT := pg_catalog.lower(pg_catalog.trim(COALESCE(p_email, '')));
  v_clean_hash TEXT := pg_catalog.lower(pg_catalog.trim(COALESCE(p_token_hash, '')));
  v_hours INTEGER := GREATEST(1, LEAST(COALESCE(p_expires_in_hours, 168), 720));
  v_expires TIMESTAMPTZ := pg_catalog.now() + pg_catalog.make_interval(hours => v_hours);
  v_inv_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT m.role
    INTO v_actor_role
    FROM public.tenant_memberships m
   WHERE m.tenant_id = p_tenant_id
     AND m.user_id = v_user_id
     AND m.status = 'active';

  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Only business owners and admins can invite team members.'
      USING ERRCODE = '42501';
  END IF;

  IF p_role = 'owner' THEN
    RAISE EXCEPTION 'Ownership cannot be assigned through an invitation.'
      USING ERRCODE = '22023';
  END IF;

  IF v_actor_role = 'admin' AND p_role NOT IN ('manager', 'staff') THEN
    RAISE EXCEPTION 'Admins can only invite managers or staff.'
      USING ERRCODE = '42501';
  END IF;

  IF v_clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Enter a valid email address.'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid invitation token hash.'
      USING ERRCODE = '22023';
  END IF;

  -- Prevent duplicate invitations for someone already in this business.
  IF EXISTS (
    SELECT 1
      FROM public.tenant_memberships m
      JOIN auth.users u ON u.id = m.user_id
     WHERE m.tenant_id = p_tenant_id
       AND pg_catalog.lower(u.email) = v_clean_email
  ) THEN
    RAISE EXCEPTION 'This user is already a member of this business.'
      USING ERRCODE = '23505';
  END IF;

  -- Automatically expire stale pending invitations for the same email.
  UPDATE public.tenant_invitations
     SET status = 'expired'
   WHERE tenant_id = p_tenant_id
     AND email = v_clean_email
     AND status = 'pending'
     AND expires_at <= pg_catalog.now();

  IF EXISTS (
    SELECT 1
      FROM public.tenant_invitations i
     WHERE i.tenant_id = p_tenant_id
       AND i.email = v_clean_email
       AND i.status = 'pending'
       AND i.accepted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'A pending invitation already exists for this email address.'
      USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.tenant_invitations (
    tenant_id,
    email,
    role,
    token_hash,
    status,
    expires_at,
    invited_by
  ) VALUES (
    p_tenant_id,
    v_clean_email,
    p_role,
    v_clean_hash,
    'pending',
    v_expires,
    v_user_id
  )
  RETURNING id INTO v_inv_id;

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
    'team.invitation_created',
    'tenant_invitation',
    v_inv_id::text,
    pg_catalog.jsonb_build_object(
      'email', v_clean_email,
      'role', p_role,
      'expires_at', v_expires
    )
  );

  RETURN QUERY SELECT v_inv_id, v_clean_email, p_role, v_expires;
END;
$$;

REVOKE ALL ON FUNCTION public.create_tenant_invitation(UUID, TEXT, public.tenant_role, TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_tenant_invitation(UUID, TEXT, public.tenant_role, TEXT, INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.revoke_tenant_invitation(p_invitation_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_actor_role public.tenant_role;
  v_inv public.tenant_invitations%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_inv
    FROM public.tenant_invitations
   WHERE id = p_invitation_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT m.role
    INTO v_actor_role
    FROM public.tenant_memberships m
   WHERE m.tenant_id = v_inv.tenant_id
     AND m.user_id = v_user_id
     AND m.status = 'active';

  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Not authorized to revoke this invitation.' USING ERRCODE = '42501';
  END IF;

  IF v_actor_role = 'admin' AND v_inv.role NOT IN ('manager', 'staff') THEN
    RAISE EXCEPTION 'Admins can only revoke manager or staff invitations.'
      USING ERRCODE = '42501';
  END IF;

  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending invitations can be revoked.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.tenant_invitations
     SET status = 'revoked',
         revoked_at = pg_catalog.now(),
         revoked_by = v_user_id
   WHERE id = v_inv.id;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    v_inv.tenant_id,
    'merchant_user',
    v_user_id,
    'team.invitation_revoked',
    'tenant_invitation',
    v_inv.id::text,
    pg_catalog.jsonb_build_object('email', v_inv.email, 'role', v_inv.role)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_tenant_invitation(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_tenant_invitation(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_invitation_preview(p_token_hash TEXT)
RETURNS TABLE (
  access_state TEXT,
  business_name TEXT,
  invited_email TEXT,
  role public.tenant_role,
  status TEXT,
  expires_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_user_email TEXT;
  v_clean_hash TEXT := pg_catalog.lower(pg_catalog.trim(COALESCE(p_token_hash, '')));
  v_inv public.tenant_invitations%ROWTYPE;
  v_business TEXT;
  v_effective_status TEXT;
  v_is_tenant_admin BOOLEAN := false;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF v_clean_hash !~ '^[0-9a-f]{64}$' THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::text, NULL::text, NULL::public.tenant_role, NULL::text, NULL::timestamptz;
    RETURN;
  END IF;

  SELECT *
    INTO v_inv
    FROM public.tenant_invitations
   WHERE token_hash = v_clean_hash;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::text, NULL::text, NULL::public.tenant_role, NULL::text, NULL::timestamptz;
    RETURN;
  END IF;

  SELECT pg_catalog.lower(u.email)
    INTO v_user_email
    FROM auth.users u
   WHERE u.id = v_user_id;

  SELECT EXISTS (
    SELECT 1
      FROM public.tenant_memberships m
     WHERE m.tenant_id = v_inv.tenant_id
       AND m.user_id = v_user_id
       AND m.status = 'active'
       AND m.role IN ('owner', 'admin')
  ) INTO v_is_tenant_admin;

  IF v_user_email IS DISTINCT FROM pg_catalog.lower(v_inv.email) AND NOT v_is_tenant_admin THEN
    RETURN QUERY SELECT 'email_mismatch'::text, NULL::text, NULL::text, NULL::public.tenant_role, NULL::text, NULL::timestamptz;
    RETURN;
  END IF;

  SELECT t.business_name
    INTO v_business
    FROM public.tenants t
   WHERE t.id = v_inv.tenant_id;

  v_effective_status := CASE
    WHEN v_inv.status = 'pending' AND v_inv.expires_at <= pg_catalog.now() THEN 'expired'
    ELSE v_inv.status
  END;

  RETURN QUERY SELECT
    'ok'::text,
    v_business,
    v_inv.email,
    v_inv.role,
    v_effective_status,
    v_inv.expires_at;
END;
$$;

REVOKE ALL ON FUNCTION public.get_invitation_preview(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_invitation_preview(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.accept_tenant_invitation(p_token_hash TEXT)
RETURNS TABLE (
  tenant_id UUID,
  role public.tenant_role
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_user_email TEXT;
  v_email_confirmed TIMESTAMPTZ;
  v_clean_hash TEXT := pg_catalog.lower(pg_catalog.trim(COALESCE(p_token_hash, '')));
  v_inv public.tenant_invitations%ROWTYPE;
  v_business TEXT;
  v_owner_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT pg_catalog.lower(u.email), u.email_confirmed_at
    INTO v_user_email, v_email_confirmed
    FROM auth.users u
   WHERE u.id = v_user_id;

  IF v_email_confirmed IS NULL THEN
    RAISE EXCEPTION 'Verify your email address before accepting an invitation.'
      USING ERRCODE = '42501';
  END IF;

  IF v_clean_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid invitation link.' USING ERRCODE = '22023';
  END IF;

  SELECT *
    INTO v_inv
    FROM public.tenant_invitations
   WHERE token_hash = v_clean_hash
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found.' USING ERRCODE = 'P0002';
  END IF;

  IF v_user_email IS DISTINCT FROM pg_catalog.lower(v_inv.email) THEN
    RAISE EXCEPTION 'Sign in with the invited email address to accept this invitation.'
      USING ERRCODE = '42501';
  END IF;

  IF v_inv.status <> 'pending' OR v_inv.accepted_at IS NOT NULL THEN
    RAISE EXCEPTION 'This invitation is no longer active.' USING ERRCODE = '22023';
  END IF;

  IF v_inv.expires_at <= pg_catalog.now() THEN
    UPDATE public.tenant_invitations
       SET status = 'expired'
     WHERE id = v_inv.id;
    RAISE EXCEPTION 'This invitation has expired.' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.tenant_memberships m
     WHERE m.tenant_id = v_inv.tenant_id
       AND m.user_id = v_user_id
  ) THEN
    RAISE EXCEPTION 'You are already a member of this business.' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.tenant_memberships (
    tenant_id,
    user_id,
    role,
    status,
    invited_by
  ) VALUES (
    v_inv.tenant_id,
    v_user_id,
    v_inv.role,
    'active',
    v_inv.invited_by
  );

  UPDATE public.tenant_invitations
     SET status = 'accepted',
         accepted_at = pg_catalog.now(),
         accepted_by = v_user_id
   WHERE id = v_inv.id;

  SELECT t.business_name
    INTO v_business
    FROM public.tenants t
   WHERE t.id = v_inv.tenant_id;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    v_inv.tenant_id,
    'merchant_user',
    v_user_id,
    'team.invitation_accepted',
    'tenant_invitation',
    v_inv.id::text,
    pg_catalog.jsonb_build_object('email', v_inv.email, 'role', v_inv.role)
  );

  -- Notify active owners and the joining team member.
  FOR v_owner_id IN
    SELECT m.user_id
      FROM public.tenant_memberships m
     WHERE m.tenant_id = v_inv.tenant_id
       AND m.role = 'owner'
       AND m.status = 'active'
  LOOP
    INSERT INTO public.notifications (
      tenant_id,
      recipient_user_id,
      event_type,
      title,
      body,
      action_url
    ) VALUES (
      v_inv.tenant_id,
      v_owner_id,
      'team.member_joined',
      'Invitation accepted',
      v_inv.email || ' joined ' || COALESCE(v_business, 'your business') || ' as ' || v_inv.role::text || '.',
      '/dashboard/team'
    );
  END LOOP;

  INSERT INTO public.notifications (
    tenant_id,
    recipient_user_id,
    event_type,
    title,
    body,
    action_url
  ) VALUES (
    v_inv.tenant_id,
    v_user_id,
    'team.joined_business',
    'Joined ' || COALESCE(v_business, 'business'),
    'You now have ' || v_inv.role::text || ' access to this workspace.',
    '/dashboard'
  );

  RETURN QUERY SELECT v_inv.tenant_id, v_inv.role;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_tenant_invitation(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_tenant_invitation(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.reject_tenant_invitation(p_token_hash TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_user_email TEXT;
  v_clean_hash TEXT := pg_catalog.lower(pg_catalog.trim(COALESCE(p_token_hash, '')));
  v_inv public.tenant_invitations%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT pg_catalog.lower(u.email)
    INTO v_user_email
    FROM auth.users u
   WHERE u.id = v_user_id;

  IF v_clean_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid invitation link.' USING ERRCODE = '22023';
  END IF;

  SELECT *
    INTO v_inv
    FROM public.tenant_invitations
   WHERE token_hash = v_clean_hash
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found.' USING ERRCODE = 'P0002';
  END IF;

  IF v_user_email IS DISTINCT FROM pg_catalog.lower(v_inv.email) THEN
    RAISE EXCEPTION 'Sign in with the invited email address to decline this invitation.'
      USING ERRCODE = '42501';
  END IF;

  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'This invitation is no longer pending.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.tenant_invitations
     SET status = 'rejected',
         rejected_at = pg_catalog.now()
   WHERE id = v_inv.id;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    v_inv.tenant_id,
    'merchant_user',
    v_user_id,
    'team.invitation_rejected',
    'tenant_invitation',
    v_inv.id::text,
    pg_catalog.jsonb_build_object('email', v_inv.email, 'role', v_inv.role)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reject_tenant_invitation(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reject_tenant_invitation(TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- 6. Atomic team member management & permission override RPCs
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.list_tenant_team_members(p_tenant_id UUID)
RETURNS TABLE (
  membership_id UUID,
  user_id UUID,
  full_name TEXT,
  email TEXT,
  role public.tenant_role,
  status public.member_status,
  created_at TIMESTAMPTZ,
  permission_overrides JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_caller_role public.tenant_role;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT m.role
    INTO v_caller_role
    FROM public.tenant_memberships m
   WHERE m.tenant_id = p_tenant_id
     AND m.user_id = v_user_id
     AND m.status = 'active';

  IF v_caller_role IS NULL THEN
    RAISE EXCEPTION 'Not authorized to view this team.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    m.id,
    m.user_id,
    p.full_name,
    CASE
      WHEN v_caller_role IN ('owner', 'admin', 'manager') OR m.user_id = v_user_id
        THEN u.email::text
      ELSE NULL::text
    END AS email,
    m.role,
    m.status,
    m.created_at,
    COALESCE(
      (
        SELECT pg_catalog.jsonb_object_agg(sp.permission_key, sp.granted)
          FROM public.staff_permissions sp
         WHERE sp.tenant_id = m.tenant_id
           AND sp.membership_id = m.id
      ),
      '{}'::jsonb
    ) AS permission_overrides
  FROM public.tenant_memberships m
  JOIN auth.users u ON u.id = m.user_id
  LEFT JOIN public.user_profiles p ON p.id = m.user_id
  WHERE m.tenant_id = p_tenant_id
  ORDER BY
    CASE m.role
      WHEN 'owner' THEN 1
      WHEN 'admin' THEN 2
      WHEN 'manager' THEN 3
      ELSE 4
    END,
    m.created_at ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.list_tenant_team_members(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_tenant_team_members(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.update_tenant_member_role(
  p_membership_id UUID,
  p_new_role public.tenant_role
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_actor_role public.tenant_role;
  v_target public.tenant_memberships%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_target
    FROM public.tenant_memberships
   WHERE id = p_membership_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team member not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT m.role
    INTO v_actor_role
    FROM public.tenant_memberships m
   WHERE m.tenant_id = v_target.tenant_id
     AND m.user_id = v_user_id
     AND m.status = 'active';

  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Only owners and admins can change team roles.' USING ERRCODE = '42501';
  END IF;

  IF v_target.user_id = v_user_id THEN
    RAISE EXCEPTION 'You cannot change your own role.' USING ERRCODE = '42501';
  END IF;

  IF v_target.role = 'owner' OR p_new_role = 'owner' THEN
    RAISE EXCEPTION 'Ownership cannot be assigned or revoked via role updates.'
      USING ERRCODE = '42501';
  END IF;

  IF v_actor_role = 'admin' AND (v_target.role NOT IN ('manager', 'staff') OR p_new_role NOT IN ('manager', 'staff')) THEN
    RAISE EXCEPTION 'Admins can only manage manager and staff roles.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.tenant_memberships
     SET role = p_new_role
   WHERE id = v_target.id;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    before_json,
    after_json
  ) VALUES (
    v_target.tenant_id,
    'merchant_user',
    v_user_id,
    'team.member_role_updated',
    'tenant_membership',
    v_target.id::text,
    pg_catalog.jsonb_build_object('role', v_target.role),
    pg_catalog.jsonb_build_object('role', p_new_role)
  );

  INSERT INTO public.notifications (
    tenant_id,
    recipient_user_id,
    event_type,
    title,
    body,
    action_url
  ) VALUES (
    v_target.tenant_id,
    v_target.user_id,
    'team.role_changed',
    'Workspace role updated',
    'Your role was updated to ' || p_new_role::text || '.',
    '/dashboard'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.update_tenant_member_role(UUID, public.tenant_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_tenant_member_role(UUID, public.tenant_role) TO authenticated;

CREATE OR REPLACE FUNCTION public.update_tenant_member_status(
  p_membership_id UUID,
  p_new_status public.member_status
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_actor_role public.tenant_role;
  v_target public.tenant_memberships%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_target
    FROM public.tenant_memberships
   WHERE id = p_membership_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team member not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT m.role
    INTO v_actor_role
    FROM public.tenant_memberships m
   WHERE m.tenant_id = v_target.tenant_id
     AND m.user_id = v_user_id
     AND m.status = 'active';

  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Only owners and admins can suspend or reactivate team members.'
      USING ERRCODE = '42501';
  END IF;

  IF v_target.user_id = v_user_id THEN
    RAISE EXCEPTION 'You cannot change your own membership status.' USING ERRCODE = '42501';
  END IF;

  IF v_target.role = 'owner' THEN
    RAISE EXCEPTION 'Business owners cannot be suspended from the team menu.'
      USING ERRCODE = '42501';
  END IF;

  IF v_actor_role = 'admin' AND v_target.role NOT IN ('manager', 'staff') THEN
    RAISE EXCEPTION 'Admins can only manage manager and staff members.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.tenant_memberships
     SET status = p_new_status
   WHERE id = v_target.id;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    before_json,
    after_json
  ) VALUES (
    v_target.tenant_id,
    'merchant_user',
    v_user_id,
    'team.member_status_updated',
    'tenant_membership',
    v_target.id::text,
    pg_catalog.jsonb_build_object('status', v_target.status),
    pg_catalog.jsonb_build_object('status', p_new_status)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.update_tenant_member_status(UUID, public.member_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_tenant_member_status(UUID, public.member_status) TO authenticated;

CREATE OR REPLACE FUNCTION public.remove_tenant_member(p_membership_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_actor_role public.tenant_role;
  v_target public.tenant_memberships%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_target
    FROM public.tenant_memberships
   WHERE id = p_membership_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team member not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT m.role
    INTO v_actor_role
    FROM public.tenant_memberships m
   WHERE m.tenant_id = v_target.tenant_id
     AND m.user_id = v_user_id
     AND m.status = 'active';

  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Only owners and admins can remove team members.'
      USING ERRCODE = '42501';
  END IF;

  IF v_target.user_id = v_user_id THEN
    RAISE EXCEPTION 'You cannot remove yourself from the workspace.' USING ERRCODE = '42501';
  END IF;

  IF v_target.role = 'owner' THEN
    RAISE EXCEPTION 'Business owners cannot be removed from the team menu.'
      USING ERRCODE = '42501';
  END IF;

  IF v_actor_role = 'admin' AND v_target.role NOT IN ('manager', 'staff') THEN
    RAISE EXCEPTION 'Admins can only remove manager and staff members.'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.tenant_memberships
   WHERE id = v_target.id;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    before_json
  ) VALUES (
    v_target.tenant_id,
    'merchant_user',
    v_user_id,
    'team.member_removed',
    'tenant_membership',
    v_target.id::text,
    pg_catalog.jsonb_build_object(
      'removed_user_id', v_target.user_id,
      'role', v_target.role
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.remove_tenant_member(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_tenant_member(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_staff_permission_override(
  p_tenant_id UUID,
  p_membership_id UUID,
  p_permission_key TEXT,
  p_granted BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_actor_role public.tenant_role;
  v_target public.tenant_memberships%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT m.role
    INTO v_actor_role
    FROM public.tenant_memberships m
   WHERE m.tenant_id = p_tenant_id
     AND m.user_id = v_user_id
     AND m.status = 'active';

  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Only owners and admins can configure permission overrides.'
      USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_target
    FROM public.tenant_memberships
   WHERE id = p_membership_id
     AND tenant_id = p_tenant_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team member not found in this business.' USING ERRCODE = 'P0002';
  END IF;

  IF v_target.user_id = v_user_id THEN
    RAISE EXCEPTION 'You cannot modify your own permission overrides.'
      USING ERRCODE = '42501';
  END IF;

  IF v_target.role = 'owner' THEN
    RAISE EXCEPTION 'Owner permissions cannot be overridden.'
      USING ERRCODE = '42501';
  END IF;

  IF v_actor_role = 'admin' AND v_target.role NOT IN ('manager', 'staff') THEN
    RAISE EXCEPTION 'Admins can only configure overrides for managers and staff.'
      USING ERRCODE = '42501';
  END IF;

  IF p_permission_key !~ '^[a-z][a-z0-9._-]{2,64}$' THEN
    RAISE EXCEPTION 'Invalid permission key.' USING ERRCODE = '22023';
  END IF;

  IF p_granted IS NULL THEN
    DELETE FROM public.staff_permissions
     WHERE tenant_id = p_tenant_id
       AND membership_id = p_membership_id
       AND permission_key = p_permission_key;
  ELSE
    INSERT INTO public.staff_permissions (
      tenant_id,
      membership_id,
      permission_key,
      granted
    ) VALUES (
      p_tenant_id,
      p_membership_id,
      p_permission_key,
      p_granted
    )
    ON CONFLICT (tenant_id, membership_id, permission_key)
    DO UPDATE SET granted = EXCLUDED.granted, updated_at = pg_catalog.now();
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
    'team.permission_override_updated',
    'staff_permission',
    p_membership_id::text,
    pg_catalog.jsonb_build_object(
      'permission_key', p_permission_key,
      'granted', p_granted
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.set_staff_permission_override(UUID, UUID, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_staff_permission_override(UUID, UUID, TEXT, BOOLEAN) TO authenticated;

-- ------------------------------------------------------------------------------
-- 7. Allowlisted audit event logger for owner/admin settings updates
-- ------------------------------------------------------------------------------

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

  IF NOT private.is_tenant_member(p_tenant_id, ARRAY['owner', 'admin']::public.tenant_role[]) THEN
    RAISE EXCEPTION 'Not authorized to record events for this business.'
      USING ERRCODE = '42501';
  END IF;

  IF p_action NOT IN (
    'tenant.settings_updated',
    'tenant.logo_updated',
    'tenant.logo_removed',
    'store.settings_updated'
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
