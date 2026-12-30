-- ==============================================================================
-- StorePilot Migration 0002: Identity, Tenancy, Stores, Domains, Plans & Audit
-- Structural tenant integrity enforced via composite (tenant_id, id) foreign keys.
-- Monetary amounts use BIGINT minor units (kobo/cents) + ISO 4217 currency code.
-- ==============================================================================

-- 1. User profiles (1:1 with auth.users)
CREATE TABLE public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  phone TEXT,
  avatar_path TEXT,
  preferred_locale TEXT NOT NULL DEFAULT 'en-NG',
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE TRIGGER trg_user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- 2. Platform super admins (completely separate plane from merchant roles)
CREATE TABLE public.platform_admins (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  role public.platform_admin_role NOT NULL,
  mfa_required BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE TRIGGER trg_platform_admins_updated_at
  BEFORE UPDATE ON public.platform_admins
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- 3. Reserved subdomains blocklist (prevents system & brand impersonation)
CREATE TABLE public.reserved_subdomains (
  label TEXT PRIMARY KEY
    CHECK (label ~ '^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$'),
  reason TEXT NOT NULL,
  cooldown_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

-- 4. Platform settings
CREATE TABLE public.platform_settings (
  key TEXT PRIMARY KEY,
  value_json JSONB NOT NULL,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

-- 5. Tenants (independent merchant business accounts)
CREATE TABLE public.tenants (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  business_name TEXT NOT NULL CHECK (char_length(trim(business_name)) BETWEEN 2 AND 120),
  slug TEXT NOT NULL UNIQUE
    CHECK (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$'),
  country_code CHAR(2) NOT NULL DEFAULT 'NG'
    CHECK (country_code ~ '^[A-Z]{2}$'),
  base_currency CHAR(3) NOT NULL DEFAULT 'NGN'
    CHECK (base_currency ~ '^[A-Z]{3}$'),
  lifecycle_status public.tenant_lifecycle NOT NULL DEFAULT 'active',
  status_changed_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  owner_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  support_email TEXT,
  tax_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE TRIGGER trg_tenants_updated_at
  BEFORE UPDATE ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- 6. Tenant memberships (users can belong to multiple independent businesses)
CREATE TABLE public.tenant_memberships (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.tenant_role NOT NULL,
  status public.member_status NOT NULL DEFAULT 'active',
  invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, user_id)
);

CREATE INDEX idx_tenant_memberships_user_lookup
  ON public.tenant_memberships (user_id, tenant_id, status);

CREATE TRIGGER trg_tenant_memberships_updated_at
  BEFORE UPDATE ON public.tenant_memberships
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- Prevent removing, demoting, or suspending the last active owner of a tenant.
CREATE OR REPLACE FUNCTION private.ensure_active_tenant_owner()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_remaining_owners INTEGER;
BEGIN
  IF (TG_OP = 'DELETE' AND OLD.role = 'owner' AND OLD.status = 'active')
     OR (
       TG_OP = 'UPDATE'
       AND OLD.role = 'owner'
       AND OLD.status = 'active'
       AND (NEW.role <> 'owner' OR NEW.status <> 'active')
     )
  THEN
    SELECT pg_catalog.count(*)
      INTO v_remaining_owners
      FROM public.tenant_memberships
     WHERE tenant_id = OLD.tenant_id
       AND id <> OLD.id
       AND role = 'owner'
       AND status = 'active';

    IF v_remaining_owners < 1 THEN
      RAISE EXCEPTION 'Cannot remove or demote the last active owner of a tenant.';
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER trg_ensure_active_tenant_owner
  BEFORE UPDATE OR DELETE ON public.tenant_memberships
  FOR EACH ROW EXECUTE FUNCTION private.ensure_active_tenant_owner();

-- 7. Staff granular permission overrides
CREATE TABLE public.staff_permissions (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL,
  membership_id UUID NOT NULL,
  permission_key TEXT NOT NULL CHECK (permission_key ~ '^[a-z][a-z0-9._-]{2,64}$'),
  granted BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, membership_id, permission_key),
  FOREIGN KEY (tenant_id, membership_id)
    REFERENCES public.tenant_memberships (tenant_id, id)
    ON DELETE CASCADE
);

CREATE TRIGGER trg_staff_permissions_updated_at
  BEFORE UPDATE ON public.staff_permissions
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- 8. Staff invitations (stores only token SHA-256 hash, never plaintext token)
CREATE TABLE public.tenant_invitations (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role public.tenant_role NOT NULL CHECK (role <> 'owner'),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  invited_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX idx_tenant_invitations_tenant
  ON public.tenant_invitations (tenant_id, expires_at);

-- 9. Stores (supports multi-store per tenant later without breaking 1:1 MVP)
CREATE TABLE public.stores (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 120),
  subdomain TEXT NOT NULL UNIQUE
    CHECK (subdomain ~ '^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$'),
  is_live BOOLEAN NOT NULL DEFAULT true,
  default_currency CHAR(3) NOT NULL DEFAULT 'NGN'
    CHECK (default_currency ~ '^[A-Z]{3}$'),
  timezone TEXT NOT NULL DEFAULT 'Africa/Lagos',
  contact_email TEXT,
  contact_phone TEXT,
  subdomain_released_at TIMESTAMPTZ,
  storefront_version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id)
);

CREATE INDEX idx_stores_tenant ON public.stores (tenant_id);

CREATE TRIGGER trg_stores_updated_at
  BEFORE UPDATE ON public.stores
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- Block reserved subdomains and cooldown labels on insert/update.
CREATE OR REPLACE FUNCTION private.check_reserved_subdomain()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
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

CREATE TRIGGER trg_stores_check_reserved_subdomain
  BEFORE INSERT OR UPDATE OF subdomain ON public.stores
  FOR EACH ROW EXECUTE FUNCTION private.check_reserved_subdomain();

-- 10. Domains (subdomain + BYO custom domain + future managed domains)
CREATE TABLE public.domains (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL,
  store_id UUID NOT NULL,
  hostname TEXT NOT NULL UNIQUE,
  type public.domain_type NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  status public.domain_status NOT NULL DEFAULT 'draft',
  ssl_status public.ssl_status NOT NULL DEFAULT 'none',
  verification_token TEXT,
  hosting_provider TEXT,
  hosting_provider_ref TEXT,
  registrar_provider TEXT,
  registrar_ref TEXT,
  auto_renew BOOLEAN NOT NULL DEFAULT false,
  expires_at TIMESTAMPTZ,
  last_checked_at TIMESTAMPTZ,
  last_error TEXT,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, store_id)
    REFERENCES public.stores (tenant_id, id)
    ON DELETE RESTRICT
);

CREATE UNIQUE INDEX idx_domains_primary_per_store
  ON public.domains (store_id)
  WHERE is_primary = true;

CREATE INDEX idx_domains_tenant_store ON public.domains (tenant_id, store_id);

CREATE TRIGGER trg_domains_updated_at
  BEFORE UPDATE ON public.domains
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- 11. Subscription plans (BIGINT minor units — NGN kobo default)
CREATE TABLE public.subscription_plans (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  monthly_price_minor BIGINT NOT NULL CHECK (monthly_price_minor >= 0),
  annual_price_minor BIGINT NOT NULL CHECK (annual_price_minor >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'NGN' CHECK (currency ~ '^[A-Z]{3}$'),
  limits_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

-- 12. Subscriptions (tracks full overdue lifecycle independently of add-ons)
CREATE TABLE public.subscriptions (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE RESTRICT,
  plan_id UUID NOT NULL REFERENCES public.subscription_plans(id) ON DELETE RESTRICT,
  billing_interval public.billing_interval NOT NULL DEFAULT 'monthly',
  status public.tenant_lifecycle NOT NULL DEFAULT 'active',
  current_period_start TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  past_due_at TIMESTAMPTZ,
  grace_ends_at TIMESTAMPTZ,
  suspended_at TIMESTAMPTZ,
  reservation_ends_at TIMESTAMPTZ,
  release_eligible_at TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
  provider_customer_code TEXT,
  provider_subscription_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX idx_subscriptions_lifecycle_sweep
  ON public.subscriptions (status, grace_ends_at, suspended_at, reservation_ends_at);

CREATE TRIGGER trg_subscriptions_updated_at
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- 13. Append-only audit logs (immutable security trail)
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  actor_type TEXT NOT NULL
    CHECK (actor_type IN ('merchant_user', 'platform_admin', 'system', 'webhook')),
  actor_id UUID,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  before_json JSONB,
  after_json JSONB,
  ip_hash TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX idx_audit_logs_tenant_created
  ON public.audit_logs (tenant_id, created_at DESC);
CREATE INDEX idx_audit_logs_created
  ON public.audit_logs (created_at DESC);

-- Prevent updates/deletes on audit_logs even from elevated roles using triggers.
CREATE OR REPLACE FUNCTION private.prevent_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only and cannot be modified or deleted.';
END;
$$;

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION private.prevent_audit_log_mutation();

-- 14. Auto-create user_profiles row on Supabase Auth signup.
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.user_profiles (id, full_name)
  VALUES (
    NEW.id,
    NULLIF(pg_catalog.trim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), '')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.handle_new_user();

-- 15. Atomic onboarding RPC: creates tenant + owner membership + store + subdomain + free plan + audit log.
CREATE OR REPLACE FUNCTION public.create_tenant_with_store(
  p_business_name TEXT,
  p_store_name TEXT,
  p_subdomain TEXT,
  p_country_code CHAR(2) DEFAULT 'NG',
  p_currency CHAR(3) DEFAULT 'NGN',
  p_root_domain TEXT DEFAULT 'storepilot.com'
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
  v_clean_sub TEXT := pg_catalog.lower(pg_catalog.trim(p_subdomain));
  v_clean_root TEXT := pg_catalog.lower(pg_catalog.trim(p_root_domain));
  v_tenant_id UUID;
  v_store_id UUID;
  v_free_plan_id UUID;
  v_hostname TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF v_clean_sub !~ '^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$' THEN
    RAISE EXCEPTION 'Subdomain must be 3-63 lowercase letters, numbers, or hyphens.'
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
    pg_catalog.trim(p_business_name),
    v_clean_sub,
    pg_catalog.upper(p_country_code),
    pg_catalog.upper(p_currency),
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
    pg_catalog.trim(p_store_name),
    v_clean_sub,
    pg_catalog.upper(p_currency),
    true
  )
  RETURNING id INTO v_store_id;

  v_hostname := v_clean_sub || '.' || v_clean_root;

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
      'business_name', pg_catalog.trim(p_business_name),
      'store_id', v_store_id,
      'subdomain', v_clean_sub,
      'currency', pg_catalog.upper(p_currency)
    )
  );

  RETURN QUERY SELECT v_tenant_id, v_store_id, v_clean_sub, v_hostname;
END;
$$;

-- 16. Public storefront context RPC (exposes ONLY non-sensitive public store info).
CREATE OR REPLACE FUNCTION public.get_public_storefront_context(p_key TEXT)
RETURNS TABLE (
  tenant_id UUID,
  store_id UUID,
  store_name TEXT,
  subdomain TEXT,
  default_currency CHAR(3),
  lifecycle_status public.tenant_lifecycle,
  is_live BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean TEXT := pg_catalog.lower(pg_catalog.trim(p_key));
BEGIN
  RETURN QUERY
  SELECT
    t.id,
    s.id,
    s.name,
    s.subdomain,
    s.default_currency,
    t.lifecycle_status,
    s.is_live
  FROM public.stores s
  JOIN public.tenants t ON t.id = s.tenant_id
  LEFT JOIN public.domains d ON d.store_id = s.id AND d.hostname = v_clean AND d.status = 'active'
  WHERE s.subdomain = v_clean OR d.hostname = v_clean
  LIMIT 1;
END;
$$;
