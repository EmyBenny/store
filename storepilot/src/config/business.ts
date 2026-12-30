import type { TenantSummary } from "@/types/database";

export const BUSINESS_CATEGORIES = [
  { value: "fashion", label: "Fashion & Apparel" },
  { value: "beauty", label: "Beauty & Cosmetics" },
  { value: "electronics", label: "Electronics & Gadgets" },
  { value: "food_grocery", label: "Food & Groceries" },
  { value: "home_living", label: "Home & Living" },
  { value: "digital_goods", label: "Digital Products & Courses" },
  { value: "health_wellness", label: "Health & Wellness" },
  { value: "books_media", label: "Books, Art & Media" },
  { value: "professional_services", label: "Services & Consulting" },
  { value: "general_retail", label: "General Retail" },
  { value: "other", label: "Other" },
] as const;

export const SUPPORTED_COUNTRIES = [
  { code: "NG", label: "Nigeria" },
  { code: "GH", label: "Ghana" },
  { code: "KE", label: "Kenya" },
  { code: "ZA", label: "South Africa" },
  { code: "GB", label: "United Kingdom" },
  { code: "US", label: "United States" },
  { code: "CA", label: "Canada" },
] as const;

export const SUPPORTED_TIMEZONES = [
  { value: "Africa/Lagos", label: "Africa/Lagos (WAT, UTC+1)" },
  { value: "Africa/Accra", label: "Africa/Accra (GMT, UTC+0)" },
  { value: "Africa/Nairobi", label: "Africa/Nairobi (EAT, UTC+3)" },
  { value: "Africa/Johannesburg", label: "Africa/Johannesburg (SAST, UTC+2)" },
  { value: "Europe/London", label: "Europe/London (GMT/BST)" },
  { value: "Europe/Paris", label: "Europe/Paris (CET/CEST)" },
  { value: "America/New_York", label: "America/New_York (ET)" },
  { value: "America/Los_Angeles", label: "America/Los_Angeles (PT)" },
  { value: "UTC", label: "UTC" },
] as const;

export interface ProfileCompletionResult {
  percentage: number;
  completedCount: number;
  totalCount: number;
  items: Array<{
    key: string;
    label: string;
    completed: boolean;
    href: string;
  }>;
}

/**
 * Calculates business profile completion strictly from real persisted fields.
 */
export function computeBusinessCompletion(
  tenant: TenantSummary,
  teamCount: number,
): ProfileCompletionResult {
  const hasAddress = Boolean(
    tenant.address_json?.line1?.trim() || tenant.address_json?.city?.trim(),
  );

  const items = [
    {
      key: "workspace",
      label: "Business workspace & store created",
      completed: Boolean(tenant.business_name && tenant.store_id),
      href: "/dashboard/store",
    },
    {
      key: "description",
      label: "Add business description",
      completed: Boolean(tenant.description?.trim()),
      href: "/dashboard/settings",
    },
    {
      key: "category",
      label: "Choose business category",
      completed: Boolean(tenant.category?.trim()),
      href: "/dashboard/settings",
    },
    {
      key: "logo",
      label: "Upload business logo",
      completed: Boolean(tenant.logo_path?.trim()),
      href: "/dashboard/settings",
    },
    {
      key: "contact",
      label: "Add support email and phone number",
      completed: Boolean(tenant.support_email?.trim() && tenant.contact_phone?.trim()),
      href: "/dashboard/settings",
    },
    {
      key: "address",
      label: "Add business address",
      completed: hasAddress,
      href: "/dashboard/settings",
    },
    {
      key: "team",
      label: "Invite a team member (optional)",
      completed: teamCount > 1,
      href: "/dashboard/team",
    },
  ];

  const completedCount = items.filter((item) => item.completed).length;
  const percentage = Math.round((completedCount / items.length) * 100);

  return {
    percentage,
    completedCount,
    totalCount: items.length,
    items,
  };
}

/**
 * Builds the public Supabase Storage URL for a validated tenant logo path.
 * Returns null if Supabase URL is unset or the path looks unsafe.
 */
export function getPublicLogoUrl(logoPath: string | null | undefined): string | null {
  if (!logoPath || logoPath.includes("..") || logoPath.startsWith("/")) {
    return null;
  }
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!baseUrl) return null;
  try {
    const parsed = new URL(baseUrl);
    return `${parsed.origin}/storage/v1/object/public/store-public/${logoPath
      .split("/")
      .map(encodeURIComponent)
      .join("/")}`;
  } catch {
    return null;
  }
}

export function getCategoryLabel(value: string | null | undefined): string {
  if (!value) return "Uncategorized";
  return BUSINESS_CATEGORIES.find((c) => c.value === value)?.label ?? value;
}

export function formatRoleLabel(role: string): string {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export function formatAuditAction(action: string): string {
  const labels: Record<string, string> = {
    "tenant.created": "Created business workspace",
    "tenant.settings_updated": "Updated business settings",
    "tenant.logo_updated": "Uploaded business logo",
    "tenant.logo_removed": "Removed business logo",
    "store.settings_updated": "Updated store settings",
    "team.invitation_created": "Created team invitation",
    "team.invitation_revoked": "Revoked team invitation",
    "team.invitation_accepted": "Accepted team invitation",
    "team.invitation_rejected": "Declined team invitation",
    "team.member_role_updated": "Updated team member role",
    "team.member_status_updated": "Updated team member status",
    "team.member_removed": "Removed team member",
    "team.permission_override_updated": "Updated permission override",
    "storefront.draft_updated": "Saved storefront draft",
    "storefront.published": "Published storefront",
    "storefront.unpublished": "Updated storefront publication status",
    "product.created": "Created product",
    "product.updated": "Updated product",
    "product.archived": "Archived product",
    "product.deleted": "Deleted product",
    "product.duplicated": "Duplicated product",
    "category.created": "Created category",
    "category.updated": "Updated category",
    "category.deleted": "Deleted category",
    "inventory.stock_adjusted": "Adjusted inventory stock",
    "digital_asset.uploaded": "Uploaded digital product file",
    "digital_asset.deleted": "Deleted digital product file",
  };
  return labels[action] ?? action;
}
