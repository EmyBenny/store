-- ==============================================================================
-- StorePilot Migration 0001: Private Schema, Enums & Core Trigger Helpers
-- Phase 1 — Multi-Tenant Foundation
-- ==============================================================================

-- Dedicated schema for SECURITY DEFINER helpers & internal triggers.
-- PostgREST / Supabase Data API does NOT expose the "private" schema by default.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- Core enums aligned with the approved Phase 0 architecture.
CREATE TYPE public.platform_admin_role AS ENUM (
  'super_admin',
  'ops',
  'support',
  'finance'
);

CREATE TYPE public.tenant_lifecycle AS ENUM (
  'active',
  'past_due',
  'grace_period',
  'suspended',
  'subdomain_reserved',
  'eligible_for_release',
  'closed'
);

CREATE TYPE public.tenant_role AS ENUM (
  'owner',
  'admin',
  'manager',
  'staff'
);

CREATE TYPE public.member_status AS ENUM (
  'active',
  'suspended'
);

CREATE TYPE public.domain_type AS ENUM (
  'subdomain',
  'custom_external',
  'custom_managed'
);

CREATE TYPE public.domain_status AS ENUM (
  'draft',
  'pending_dns',
  'dns_verified',
  'ssl_provisioning',
  'active',
  'misconfigured',
  'expired',
  'suspended',
  'released'
);

CREATE TYPE public.ssl_status AS ENUM (
  'none',
  'pending',
  'active',
  'failed'
);

CREATE TYPE public.billing_interval AS ENUM (
  'monthly',
  'annual'
);

-- Shared updated_at trigger function with locked search_path.
CREATE OR REPLACE FUNCTION private.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;
