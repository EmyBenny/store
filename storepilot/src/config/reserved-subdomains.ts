/**
 * Mirror of reserved_subdomains seeded in supabase/seed.sql.
 * Used for instant client/server form validation before hitting Postgres.
 * The database trigger remains the authoritative enforcement layer.
 */
export const RESERVED_SUBDOMAINS = new Set<string>([
  "www",
  "app",
  "admin",
  "api",
  "auth",
  "login",
  "signin",
  "signup",
  "dashboard",
  "mail",
  "email",
  "webmail",
  "smtp",
  "imap",
  "pop",
  "ftp",
  "cdn",
  "static",
  "assets",
  "docs",
  "help",
  "support",
  "status",
  "billing",
  "pay",
  "payments",
  "checkout",
  "store",
  "stores",
  "shop",
  "security",
  "trust",
  "legal",
  "abuse",
  "root",
  "storepilot",
  "benny",
  "bennydigital",
  "paystack",
  "gtbank",
  "accessbank",
  "zenithbank",
  "firstbank",
  "uba",
  "opay",
  "palmpay",
  "moniepoint",
]);

export function isReservedSubdomain(label: string): boolean {
  return RESERVED_SUBDOMAINS.has(label.trim().toLowerCase());
}
