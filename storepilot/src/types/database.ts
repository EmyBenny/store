export type TenantRole = "owner" | "admin" | "manager" | "staff";
export type PlatformAdminRole = "super_admin" | "ops" | "support" | "finance";
export type MemberStatus = "active" | "suspended";
export type InvitationStatus = "pending" | "accepted" | "rejected" | "revoked" | "expired";
export type TenantLifecycle =
  | "active"
  | "past_due"
  | "grace_period"
  | "suspended"
  | "subdomain_reserved"
  | "eligible_for_release"
  | "closed";

export type DomainType = "subdomain" | "custom_external" | "custom_managed";
export type DomainStatus =
  | "draft"
  | "pending_dns"
  | "dns_verified"
  | "ssl_provisioning"
  | "active"
  | "misconfigured"
  | "expired"
  | "suspended"
  | "released";

export interface BusinessAddress {
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  postal_code?: string;
  country?: string;
}

export interface TenantPreferences {
  order_prefix?: string;
  low_stock_threshold?: number;
  tax_inclusive_pricing?: boolean;
  customer_notes_enabled?: boolean;
}

export interface UserProfile {
  id: string;
  full_name: string | null;
  phone: string | null;
  avatar_path: string | null;
  preferred_locale: string;
  created_at: string;
  updated_at: string;
}

export interface TenantSummary {
  id: string;
  business_name: string;
  slug: string;
  description: string | null;
  category: string | null;
  logo_path: string | null;
  support_email: string | null;
  contact_phone: string | null;
  address_json: BusinessAddress;
  timezone: string;
  preferences_json: TenantPreferences;
  country_code: string;
  base_currency: string;
  lifecycle_status: TenantLifecycle;
  role: TenantRole;
  store_id: string | null;
  store_name: string | null;
  subdomain: string | null;
  store_is_live: boolean;
  store_contact_email: string | null;
  store_contact_phone: string | null;
  primary_hostname: string | null;
}

export interface PublicStorefrontContext {
  store_name: string;
  default_currency: string;
  availability: "live" | "paused";
}

export interface TeamMember {
  membership_id: string;
  user_id: string;
  full_name: string | null;
  email: string | null;
  role: TenantRole;
  status: MemberStatus;
  created_at: string;
  permission_overrides: Record<string, boolean>;
}

export interface TenantInvitation {
  id: string;
  tenant_id: string;
  email: string;
  role: Exclude<TenantRole, "owner">;
  status: InvitationStatus;
  expires_at: string;
  accepted_at: string | null;
  rejected_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface InvitationPreview {
  access_state: "ok" | "not_found" | "email_mismatch";
  business_name: string | null;
  invited_email: string | null;
  role: TenantRole | null;
  status: InvitationStatus | null;
  expires_at: string | null;
}

export interface AuditLogEntry {
  id: string;
  tenant_id: string | null;
  actor_type: string;
  actor_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  after_json: Record<string, unknown> | null;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  tenant_id: string | null;
  event_type: string;
  title: string;
  body: string | null;
  action_url: string | null;
  read_at: string | null;
  created_at: string;
}

export interface SubscriptionSummary {
  id: string;
  billing_interval: "monthly" | "annual";
  status: TenantLifecycle;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  plan_code: string;
  plan_name: string;
  monthly_price_minor: string;
  annual_price_minor: string;
  currency: string;
  limits_json: Record<string, unknown>;
}
