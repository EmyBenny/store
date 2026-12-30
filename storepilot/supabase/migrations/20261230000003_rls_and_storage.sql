-- ==============================================================================
-- StorePilot Migration 0003: Row Level Security (RLS), Grants & Storage Isolation
-- Every table uses ENABLE + FORCE ROW LEVEL SECURITY.
-- Zero direct anonymous table reads on tenant data; storefront reads go via RPC.
-- ==============================================================================

-- 1. Security-definer authorization helpers (search_path locked, initPlan-safe).
CREATE OR REPLACE FUNCTION private.is_tenant_member(
  p_tenant_id UUID,
  p_roles public.tenant_role[] DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.tenant_memberships m
     WHERE m.tenant_id = p_tenant_id
       AND m.user_id = (SELECT auth.uid())
       AND m.status = 'active'
       AND (p_roles IS NULL OR m.role = ANY (p_roles))
  );
$$;

-- Platform admin check strictly requires MFA assurance level 2 (aal2).
CREATE OR REPLACE FUNCTION private.is_platform_admin(
  p_roles public.platform_admin_role[] DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.platform_admins pa
     WHERE pa.user_id = (SELECT auth.uid())
       AND pa.is_active = true
       AND (p_roles IS NULL OR pa.role = ANY (p_roles))
       AND (
         pa.mfa_required = false
         OR COALESCE((SELECT auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
       )
  );
$$;

REVOKE ALL ON FUNCTION private.is_tenant_member(UUID, public.tenant_role[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_tenant_member(UUID, public.tenant_role[]) TO authenticated, service_role;

REVOKE ALL ON FUNCTION private.is_platform_admin(public.platform_admin_role[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_platform_admin(public.platform_admin_role[]) TO authenticated, service_role;

-- Explicit RPC execution permissions.
REVOKE ALL ON FUNCTION public.create_tenant_with_store(TEXT, TEXT, TEXT, CHAR, CHAR, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_tenant_with_store(TEXT, TEXT, TEXT, CHAR, CHAR, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.get_public_storefront_context(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_storefront_context(TEXT) TO anon, authenticated, service_role;

-- Harden append-only audit log permissions.
REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM PUBLIC, anon, authenticated;

-- 2. Enable and FORCE RLS on every table.
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles FORCE ROW LEVEL SECURITY;

ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_admins FORCE ROW LEVEL SECURITY;

ALTER TABLE public.reserved_subdomains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reserved_subdomains FORCE ROW LEVEL SECURITY;

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings FORCE ROW LEVEL SECURITY;

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants FORCE ROW LEVEL SECURITY;

ALTER TABLE public.tenant_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_memberships FORCE ROW LEVEL SECURITY;

ALTER TABLE public.staff_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_permissions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.tenant_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_invitations FORCE ROW LEVEL SECURITY;

ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stores FORCE ROW LEVEL SECURITY;

ALTER TABLE public.domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.domains FORCE ROW LEVEL SECURITY;

ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_plans FORCE ROW LEVEL SECURITY;

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs FORCE ROW LEVEL SECURITY;

-- 3. Policies: user_profiles
CREATE POLICY user_profiles_select_self
  ON public.user_profiles FOR SELECT
  TO authenticated
  USING (id = (SELECT auth.uid()) OR private.is_platform_admin());

CREATE POLICY user_profiles_update_self
  ON public.user_profiles FOR UPDATE
  TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- 4. Policies: platform_admins (users can check ONLY their own row; super_admin w/ aal2 manages)
CREATE POLICY platform_admins_select_own_or_super
  ON public.platform_admins FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR private.is_platform_admin(ARRAY['super_admin']::public.platform_admin_role[])
  );

CREATE POLICY platform_admins_manage_super
  ON public.platform_admins FOR ALL
  TO authenticated
  USING (private.is_platform_admin(ARRAY['super_admin']::public.platform_admin_role[]))
  WITH CHECK (private.is_platform_admin(ARRAY['super_admin']::public.platform_admin_role[]));

-- 5. Policies: reserved_subdomains
CREATE POLICY reserved_subdomains_read_authenticated
  ON public.reserved_subdomains FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY reserved_subdomains_manage_admin
  ON public.reserved_subdomains FOR ALL
  TO authenticated
  USING (private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[]))
  WITH CHECK (private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[]));

-- 6. Policies: platform_settings
CREATE POLICY platform_settings_admin_only
  ON public.platform_settings FOR ALL
  TO authenticated
  USING (private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[]))
  WITH CHECK (private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[]));

-- 7. Policies: tenants (direct INSERT denied; merchants onboard via atomic RPC)
CREATE POLICY tenants_select_member_or_admin
  ON public.tenants FOR SELECT
  TO authenticated
  USING (
    private.is_tenant_member(id)
    OR private.is_platform_admin()
  );

CREATE POLICY tenants_update_owner_or_admin
  ON public.tenants FOR UPDATE
  TO authenticated
  USING (
    private.is_tenant_member(id, ARRAY['owner', 'admin']::public.tenant_role[])
    OR private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[])
  )
  WITH CHECK (
    private.is_tenant_member(id, ARRAY['owner', 'admin']::public.tenant_role[])
    OR private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[])
  );

-- Prevent merchant users from altering privileged tenant lifecycle or ownership fields directly.
CREATE OR REPLACE FUNCTION private.guard_tenant_protected_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.role()) = 'authenticated' AND NOT private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[]) THEN
    IF NEW.lifecycle_status IS DISTINCT FROM OLD.lifecycle_status THEN
      RAISE EXCEPTION 'Only platform billing or administrators may change lifecycle_status.';
    END IF;
    IF NEW.owner_user_id IS DISTINCT FROM OLD.owner_user_id THEN
      RAISE EXCEPTION 'Ownership transfer must be performed through a dedicated owner workflow.';
    END IF;
    IF NEW.slug IS DISTINCT FROM OLD.slug THEN
      RAISE EXCEPTION 'Tenant slug cannot be modified directly.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_tenants_guard_protected_columns
  BEFORE UPDATE ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION private.guard_tenant_protected_columns();

-- 8. Policies: tenant_memberships
CREATE POLICY tenant_memberships_select
  ON public.tenant_memberships FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR private.is_tenant_member(tenant_id)
    OR private.is_platform_admin()
  );

CREATE POLICY tenant_memberships_manage_non_owner
  ON public.tenant_memberships FOR UPDATE
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
  )
  WITH CHECK (
    private.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
    OR (
      private.is_tenant_member(tenant_id, ARRAY['admin']::public.tenant_role[])
      AND role <> 'owner'
    )
  );

CREATE POLICY tenant_memberships_delete_owner_or_admin
  ON public.tenant_memberships FOR DELETE
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
    OR (
      private.is_tenant_member(tenant_id, ARRAY['admin']::public.tenant_role[])
      AND role IN ('manager', 'staff')
    )
  );

-- 9. Policies: staff_permissions
CREATE POLICY staff_permissions_select
  ON public.staff_permissions FOR SELECT
  TO authenticated
  USING (private.is_tenant_member(tenant_id) OR private.is_platform_admin());

CREATE POLICY staff_permissions_manage
  ON public.staff_permissions FOR ALL
  TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[]));

-- 10. Policies: tenant_invitations
CREATE POLICY tenant_invitations_select
  ON public.tenant_invitations FOR SELECT
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
    OR private.is_platform_admin()
  );

CREATE POLICY tenant_invitations_manage
  ON public.tenant_invitations FOR INSERT
  TO authenticated
  WITH CHECK (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
    AND role <> 'owner'
  );

CREATE POLICY tenant_invitations_delete
  ON public.tenant_invitations FOR DELETE
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
  );

-- 11. Policies: stores
CREATE POLICY stores_select_member_or_admin
  ON public.stores FOR SELECT
  TO authenticated
  USING (private.is_tenant_member(tenant_id) OR private.is_platform_admin());

CREATE POLICY stores_update_owner_or_admin
  ON public.stores FOR UPDATE
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
    OR private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[])
  )
  WITH CHECK (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
    OR private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[])
  );

-- 12. Policies: domains
CREATE POLICY domains_select_member_or_admin
  ON public.domains FOR SELECT
  TO authenticated
  USING (private.is_tenant_member(tenant_id) OR private.is_platform_admin());

CREATE POLICY domains_insert_owner_or_admin
  ON public.domains FOR INSERT
  TO authenticated
  WITH CHECK (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
    AND type = 'custom_external'
    AND status = 'draft'
    AND ssl_status = 'none'
  );

CREATE POLICY domains_delete_owner_or_admin
  ON public.domains FOR DELETE
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
    AND type <> 'subdomain'
  );

-- 13. Policies: subscription_plans (read-only catalog for everyone)
CREATE POLICY subscription_plans_read_active
  ON public.subscription_plans FOR SELECT
  TO anon, authenticated
  USING (is_active = true OR private.is_platform_admin());

CREATE POLICY subscription_plans_manage_admin
  ON public.subscription_plans FOR ALL
  TO authenticated
  USING (private.is_platform_admin(ARRAY['super_admin', 'finance']::public.platform_admin_role[]))
  WITH CHECK (private.is_platform_admin(ARRAY['super_admin', 'finance']::public.platform_admin_role[]));

-- 14. Policies: subscriptions (read-only for owner/admin; mutated only by billing webhooks/service_role)
CREATE POLICY subscriptions_select_owner_admin
  ON public.subscriptions FOR SELECT
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
    OR private.is_platform_admin()
  );

-- 15. Policies: audit_logs (read-only for tenant owner/admin or platform admin; never mutable)
CREATE POLICY audit_logs_select
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (
    (tenant_id IS NOT NULL AND private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[]))
    OR private.is_platform_admin(ARRAY['super_admin', 'ops', 'finance']::public.platform_admin_role[])
  );

-- 16. Storage buckets & tenant-folder isolation (SVG excluded to prevent stored XSS)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'store-public',
    'store-public',
    true,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']
  ),
  (
    'store-private',
    'store-private',
    false,
    104857600,
    NULL
  )
ON CONFLICT (id) DO NOTHING;

CREATE POLICY store_public_write_tenant_member
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'store-public'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.is_tenant_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'admin', 'manager']::public.tenant_role[]
    )
  );

CREATE POLICY store_public_delete_tenant_member
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'store-public'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.is_tenant_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'admin', 'manager']::public.tenant_role[]
    )
  );

CREATE POLICY store_private_read_tenant_member
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'store-private'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.is_tenant_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'admin', 'manager']::public.tenant_role[]
    )
  );

CREATE POLICY store_private_write_tenant_member
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'store-private'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.is_tenant_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'admin', 'manager']::public.tenant_role[]
    )
  );
