import type { Permission } from "@/types/auth";
import type { PlatformAdminRole, TenantRole } from "@/types/database";

const ROLE_PERMISSIONS: Readonly<Record<TenantRole, readonly Permission[]>> = {
  owner: [
    "tenant.update",
    "billing.manage",
    "domains.manage",
    "email.manage",
    "payments.configure",
    "staff.manage",
    "products.write",
    "inventory.write",
    "orders.fulfil",
    "orders.refund",
    "customers.export",
    "store.theme.write",
    "audit.read",
  ],
  admin: [
    "tenant.update",
    "billing.manage",
    "domains.manage",
    "email.manage",
    "staff.manage",
    "products.write",
    "inventory.write",
    "orders.fulfil",
    "orders.refund",
    "customers.export",
    "store.theme.write",
    "audit.read",
  ],
  manager: [
    "products.write",
    "inventory.write",
    "orders.fulfil",
    "store.theme.write",
  ],
  staff: ["orders.fulfil"],
};

export function roleHasPermission(role: TenantRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function canAssignRole(actorRole: TenantRole, targetRole: TenantRole): boolean {
  if (targetRole === "owner") return false;
  if (actorRole === "owner") return true;
  if (actorRole === "admin") {
    return targetRole === "manager" || targetRole === "staff";
  }
  return false;
}

export function isAllowedPlatformAdminRole(
  actual: PlatformAdminRole | null | undefined,
  allowed?: readonly PlatformAdminRole[],
): boolean {
  if (!actual) return false;
  if (!allowed || allowed.length === 0) return true;
  return allowed.includes(actual);
}
