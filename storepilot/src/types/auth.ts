import type { PlatformAdminRole, TenantRole, TenantSummary, UserProfile } from "@/types/database";

export interface AuthenticatedContext {
  userId: string;
  email: string;
  emailVerified: boolean;
  aal: "aal1" | "aal2";
  profile: UserProfile | null;
  memberships: TenantSummary[];
  activeTenant: TenantSummary | null;
  unreadNotificationsCount: number;
  platformAdmin: {
    role: PlatformAdminRole;
    mfaRequired: boolean;
    isActive: boolean;
  } | null;
}

export interface ActionResult<T = void> {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string[]>;
  data?: T;
}

export type Permission =
  | "tenant.update"
  | "billing.manage"
  | "domains.manage"
  | "email.manage"
  | "payments.configure"
  | "staff.manage"
  | "products.write"
  | "inventory.write"
  | "orders.fulfil"
  | "orders.refund"
  | "customers.export"
  | "store.theme.write"
  | "audit.read";

export const OVERRIDABLE_PERMISSIONS: ReadonlyArray<{
  key: Permission;
  label: string;
  description: string;
}> = [
  { key: "tenant.update", label: "Business settings", description: "Edit business profile and preferences" },
  { key: "staff.manage", label: "Team management", description: "Invite and manage manager/staff members" },
  { key: "products.write", label: "Catalog editing", description: "Manage products once catalog launches" },
  { key: "inventory.write", label: "Inventory updates", description: "Adjust stock quantities" },
  { key: "orders.fulfil", label: "Order fulfilment", description: "Process and fulfil incoming orders" },
  { key: "orders.refund", label: "Order refunds", description: "Issue customer refunds" },
  { key: "customers.export", label: "Customer export", description: "Export customer directory records" },
  { key: "store.theme.write", label: "Storefront setup", description: "Configure store identity and availability" },
  { key: "domains.manage", label: "Domains", description: "Configure custom domain records" },
  { key: "audit.read", label: "Activity log", description: "View workspace audit events" },
];

export interface TenantAuthResult {
  userId: string;
  tenantId: string;
  role: TenantRole;
}
