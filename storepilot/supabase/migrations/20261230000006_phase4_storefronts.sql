-- ==============================================================================
-- StorePilot Migration 0006: Phase 4 Storefront Builder & Themes
-- Preserves all Phase 1-3 RLS protections and public RPC minimization.
-- ==============================================================================

-- 1. Storefront configuration table (draft vs published separation per store)
CREATE TABLE IF NOT EXISTS public.storefront_configs (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL,
  store_id UUID NOT NULL UNIQUE,
  publication_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (publication_status IN ('draft', 'published', 'paused')),
  theme_key TEXT NOT NULL DEFAULT 'modern-minimal'
    CHECK (
      theme_key IN (
        'modern-minimal',
        'fashion-boutique',
        'electronics-store',
        'beauty-cosmetics',
        'grocery-food',
        'general-retail'
      )
    ),
  draft_config JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (pg_catalog.jsonb_typeof(draft_config) = 'object'),
  published_config JSONB
    CHECK (published_config IS NULL OR pg_catalog.jsonb_typeof(published_config) = 'object'),
  published_version INTEGER NOT NULL DEFAULT 0 CHECK (published_version >= 0),
  published_at TIMESTAMPTZ,
  published_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  preview_token_hash TEXT UNIQUE
    CHECK (preview_token_hash IS NULL OR preview_token_hash ~ '^[0-9a-f]{64}$'),
  preview_token_expires_at TIMESTAMPTZ,
  seo_title TEXT CHECK (seo_title IS NULL OR pg_catalog.char_length(seo_title) <= 120),
  seo_description TEXT CHECK (seo_description IS NULL OR pg_catalog.char_length(seo_description) <= 320),
  favicon_path TEXT CHECK (
    favicon_path IS NULL
    OR (
      pg_catalog.char_length(favicon_path) <= 255
      AND favicon_path NOT LIKE '%..%'
    )
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, store_id)
    REFERENCES public.stores (tenant_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_storefront_configs_tenant
  ON public.storefront_configs (tenant_id);

DROP TRIGGER IF EXISTS trg_storefront_configs_updated_at ON public.storefront_configs;
CREATE TRIGGER trg_storefront_configs_updated_at
  BEFORE UPDATE ON public.storefront_configs
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- Enable & FORCE Row Level Security
ALTER TABLE public.storefront_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storefront_configs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS storefront_configs_select_member ON public.storefront_configs;
CREATE POLICY storefront_configs_select_member
  ON public.storefront_configs FOR SELECT
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id)
    OR private.is_platform_admin()
  );

DROP POLICY IF EXISTS storefront_configs_insert_member ON public.storefront_configs;
CREATE POLICY storefront_configs_insert_member
  ON public.storefront_configs FOR INSERT
  TO authenticated
  WITH CHECK (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[])
    AND publication_status = 'draft'
    AND published_config IS NULL
    AND published_version = 0
  );

DROP POLICY IF EXISTS storefront_configs_update_member ON public.storefront_configs;
CREATE POLICY storefront_configs_update_member
  ON public.storefront_configs FOR UPDATE
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[])
  )
  WITH CHECK (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[])
  );

-- Prevent non-owner/admin roles (and direct client updates) from forging publication state.
CREATE OR REPLACE FUNCTION private.guard_storefront_publish_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.role()) = 'authenticated' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.store_id IS DISTINCT FROM OLD.store_id
    THEN
      RAISE EXCEPTION 'Storefront tenant_id and store_id cannot be modified.'
        USING ERRCODE = '42501';
    END IF;

    IF (
      NEW.publication_status IS DISTINCT FROM OLD.publication_status
      OR NEW.published_config IS DISTINCT FROM OLD.published_config
      OR NEW.published_version IS DISTINCT FROM OLD.published_version
      OR NEW.published_at IS DISTINCT FROM OLD.published_at
      OR NEW.published_by IS DISTINCT FROM OLD.published_by
    ) AND NOT private.is_tenant_member(OLD.tenant_id, ARRAY['owner', 'admin']::public.tenant_role[]) THEN
      RAISE EXCEPTION 'Only business owners and admins can publish or unpublish a storefront.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_storefront_configs_guard_publish ON public.storefront_configs;
CREATE TRIGGER trg_storefront_configs_guard_publish
  BEFORE UPDATE ON public.storefront_configs
  FOR EACH ROW EXECUTE FUNCTION private.guard_storefront_publish_columns();

-- 2. Defense-in-depth: block dangerous extensions inside public storage bucket uploads.
DROP POLICY IF EXISTS store_public_write_tenant_member ON storage.objects;
CREATE POLICY store_public_write_tenant_member
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'store-public'
    AND name NOT LIKE '%..%'
    AND pg_catalog.lower(name) !~ '\.(exe|sh|bat|cmd|js|mjs|cjs|php|py|rb|html|htm|svg)$'
    AND (storage.foldername(name))[2] IS NOT NULL
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.is_tenant_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'admin', 'manager']::public.tenant_role[]
    )
  );

-- 3. Atomic storefront publication RPCs (owner/admin only)
CREATE OR REPLACE FUNCTION public.publish_storefront(p_store_id UUID)
RETURNS TABLE (
  published_version INTEGER,
  published_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_store public.stores%ROWTYPE;
  v_cfg public.storefront_configs%ROWTYPE;
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_new_ver INTEGER;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_store FROM public.stores WHERE id = p_store_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store not found.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT private.is_tenant_member(v_store.tenant_id, ARRAY['owner', 'admin']::public.tenant_role[]) THEN
    RAISE EXCEPTION 'Only business owners and admins can publish this storefront.'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.storefront_configs (tenant_id, store_id, theme_key, draft_config, publication_status)
  VALUES (v_store.tenant_id, v_store.id, 'modern-minimal', '{}'::jsonb, 'draft')
  ON CONFLICT (store_id) DO NOTHING;

  SELECT * INTO v_cfg
    FROM public.storefront_configs
   WHERE store_id = v_store.id
   FOR UPDATE;

  v_new_ver := v_cfg.published_version + 1;

  UPDATE public.storefront_configs
     SET publication_status = 'published',
         published_config = v_cfg.draft_config,
         published_version = v_new_ver,
         published_at = v_now,
         published_by = v_user_id
   WHERE id = v_cfg.id;

  UPDATE public.stores
     SET is_live = true,
         storefront_version = v_new_ver
   WHERE id = v_store.id;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    v_store.tenant_id,
    'merchant_user',
    v_user_id,
    'storefront.published',
    'storefront_config',
    v_cfg.id::text,
    pg_catalog.jsonb_build_object(
      'theme_key', v_cfg.theme_key,
      'published_version', v_new_ver
    )
  );

  RETURN QUERY SELECT v_new_ver, v_now;
END;
$$;

REVOKE ALL ON FUNCTION public.publish_storefront(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_storefront(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.unpublish_storefront(
  p_store_id UUID,
  p_target_status TEXT DEFAULT 'paused'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_store public.stores%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF p_target_status NOT IN ('draft', 'paused') THEN
    RAISE EXCEPTION 'Target status must be draft or paused.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_store FROM public.stores WHERE id = p_store_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store not found.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT private.is_tenant_member(v_store.tenant_id, ARRAY['owner', 'admin']::public.tenant_role[]) THEN
    RAISE EXCEPTION 'Only business owners and admins can unpublish this storefront.'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.storefront_configs (tenant_id, store_id, theme_key, draft_config, publication_status)
  VALUES (v_store.tenant_id, v_store.id, 'modern-minimal', '{}'::jsonb, p_target_status)
  ON CONFLICT (store_id) DO UPDATE
    SET publication_status = p_target_status;

  UPDATE public.stores
     SET is_live = false
   WHERE id = v_store.id;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    v_store.tenant_id,
    'merchant_user',
    v_user_id,
    'storefront.unpublished',
    'storefront_config',
    v_store.id::text,
    pg_catalog.jsonb_build_object('publication_status', p_target_status)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.unpublish_storefront(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unpublish_storefront(UUID, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.rotate_storefront_preview_token(
  p_store_id UUID,
  p_token_hash TEXT,
  p_expires_in_hours INTEGER DEFAULT 24
)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_store public.stores%ROWTYPE;
  v_clean_hash TEXT := pg_catalog.lower(pg_catalog.trim(COALESCE(p_token_hash, '')));
  v_hours INTEGER := GREATEST(1, LEAST(COALESCE(p_expires_in_hours, 24), 168));
  v_expires TIMESTAMPTZ := pg_catalog.now() + pg_catalog.make_interval(hours => v_hours);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF v_clean_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid preview token hash.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_store FROM public.stores WHERE id = p_store_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store not found.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT private.is_tenant_member(v_store.tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]) THEN
    RAISE EXCEPTION 'Not authorized to generate preview links.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.storefront_configs (
    tenant_id,
    store_id,
    theme_key,
    draft_config,
    publication_status,
    preview_token_hash,
    preview_token_expires_at
  ) VALUES (
    v_store.tenant_id,
    v_store.id,
    'modern-minimal',
    '{}'::jsonb,
    'draft',
    v_clean_hash,
    v_expires
  )
  ON CONFLICT (store_id) DO UPDATE
    SET preview_token_hash = v_clean_hash,
        preview_token_expires_at = v_expires;

  RETURN v_expires;
END;
$$;

REVOKE ALL ON FUNCTION public.rotate_storefront_preview_token(UUID, TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rotate_storefront_preview_token(UUID, TEXT, INTEGER) TO authenticated;

-- 4. Public & authorized preview storefront bundle RPCs (zero private tenant IDs leaked!)
CREATE OR REPLACE FUNCTION public.get_public_storefront_bundle(p_key TEXT)
RETURNS TABLE (
  store_name TEXT,
  business_name TEXT,
  default_currency CHAR(3),
  availability TEXT,
  theme_key TEXT,
  config JSONB,
  seo_title TEXT,
  seo_description TEXT,
  favicon_path TEXT,
  logo_path TEXT,
  support_email TEXT,
  contact_phone TEXT,
  address_json JSONB,
  canonical_hostname TEXT,
  is_preview BOOLEAN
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
    t.business_name,
    s.default_currency,
    CASE
      WHEN t.lifecycle_status NOT IN ('active', 'past_due', 'grace_period') THEN 'paused'
      WHEN NOT s.is_live OR COALESCE(sc.publication_status, 'draft') = 'paused' THEN 'paused'
      WHEN COALESCE(sc.publication_status, 'draft') = 'draft' THEN 'draft'
      ELSE 'live'
    END AS availability,
    COALESCE(sc.theme_key, 'modern-minimal'),
    COALESCE(sc.published_config, '{}'::jsonb),
    sc.seo_title,
    sc.seo_description,
    sc.favicon_path,
    t.logo_path,
    COALESCE(s.contact_email, t.support_email),
    COALESCE(s.contact_phone, t.contact_phone),
    t.address_json,
    (
      SELECT pd.hostname
        FROM public.domains pd
       WHERE pd.store_id = s.id
         AND pd.status = 'active'
       ORDER BY pd.is_primary DESC, pd.created_at ASC
       LIMIT 1
    ) AS canonical_hostname,
    false AS is_preview
  FROM public.stores s
  JOIN public.tenants t ON t.id = s.tenant_id
  LEFT JOIN public.storefront_configs sc ON sc.store_id = s.id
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

REVOKE ALL ON FUNCTION public.get_public_storefront_bundle(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_storefront_bundle(TEXT) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_preview_storefront_bundle(
  p_key TEXT,
  p_token_hash TEXT DEFAULT NULL
)
RETURNS TABLE (
  store_name TEXT,
  business_name TEXT,
  default_currency CHAR(3),
  availability TEXT,
  theme_key TEXT,
  config JSONB,
  seo_title TEXT,
  seo_description TEXT,
  favicon_path TEXT,
  logo_path TEXT,
  support_email TEXT,
  contact_phone TEXT,
  address_json JSONB,
  canonical_hostname TEXT,
  is_preview BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean TEXT := pg_catalog.lower(pg_catalog.trim(COALESCE(p_key, '')));
  v_hash TEXT := NULLIF(pg_catalog.lower(pg_catalog.trim(COALESCE(p_token_hash, ''))), '');
  v_user_id UUID := (SELECT auth.uid());
BEGIN
  IF v_clean = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    s.name,
    t.business_name,
    s.default_currency,
    'live'::text AS availability,
    COALESCE(sc.theme_key, 'modern-minimal'),
    COALESCE(sc.draft_config, sc.published_config, '{}'::jsonb),
    sc.seo_title,
    sc.seo_description,
    sc.favicon_path,
    t.logo_path,
    COALESCE(s.contact_email, t.support_email),
    COALESCE(s.contact_phone, t.contact_phone),
    t.address_json,
    (
      SELECT pd.hostname
        FROM public.domains pd
       WHERE pd.store_id = s.id
         AND pd.status = 'active'
       ORDER BY pd.is_primary DESC, pd.created_at ASC
       LIMIT 1
    ) AS canonical_hostname,
    true AS is_preview
  FROM public.stores s
  JOIN public.tenants t ON t.id = s.tenant_id
  LEFT JOIN public.storefront_configs sc ON sc.store_id = s.id
  LEFT JOIN public.domains d
    ON d.store_id = s.id
   AND d.hostname = v_clean
   AND d.status = 'active'
  WHERE (
      (s.subdomain = v_clean AND s.subdomain_released_at IS NULL)
      OR d.hostname = v_clean
    )
    AND t.lifecycle_status <> 'closed'
    AND (
      (
        v_hash IS NOT NULL
        AND v_hash ~ '^[0-9a-f]{64}$'
        AND sc.preview_token_hash = v_hash
        AND sc.preview_token_expires_at > pg_catalog.now()
      )
      OR (
        v_user_id IS NOT NULL
        AND private.is_tenant_member(s.tenant_id)
      )
    )
  ORDER BY (d.hostname = v_clean) DESC
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.get_preview_storefront_bundle(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_preview_storefront_bundle(TEXT, TEXT) TO anon, authenticated, service_role;
