"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  Boxes,
  Check,
  ChevronDown,
  CreditCard,
  Globe,
  HelpCircle,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Palette,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  UserCircle,
  Users,
  X,
} from "lucide-react";
import { getPublicLogoUrl } from "@/config/business";
import { logoutAction } from "@/modules/auth/actions";
import { switchTenantAction } from "@/modules/tenants/actions";
import type { TenantSummary } from "@/types/database";

interface DashboardShellClientProps {
  displayName: string;
  email: string;
  memberships: TenantSummary[];
  activeTenant: TenantSummary | null;
  unreadNotificationsCount: number;
  isPlatformAdmin: boolean;
  children: React.ReactNode;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  statusHint?: string;
}

const PRIMARY_NAV: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "My Store", href: "/dashboard/store", icon: Store },
  { label: "Storefront", href: "/dashboard/storefront", icon: Palette },
  { label: "Products", href: "/dashboard/products", icon: Package },
  { label: "Categories", href: "/dashboard/categories", icon: Tag },
  { label: "Inventory", href: "/dashboard/inventory", icon: Boxes },
  { label: "Orders", href: "/dashboard/orders", icon: ShoppingBag },
  { label: "Payments", href: "/dashboard/payments", icon: CreditCard },
  { label: "Customers", href: "/dashboard/customers", icon: UserCircle },
  { label: "Analytics", href: "/dashboard/analytics", icon: BarChart3 },
];

const MANAGEMENT_NAV: NavItem[] = [
  { label: "Commerce & Paystack", href: "/dashboard/settings/commerce", icon: ShoppingBag },
  { label: "Team & Staff", href: "/dashboard/team", icon: Users },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
  { label: "Domains & Email", href: "/dashboard/domains-email", icon: Globe, statusHint: "Planned" },
  { label: "Billing", href: "/dashboard/billing", icon: CreditCard },
];

function isRouteActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function BusinessInitials({ tenant }: { tenant: TenantSummary | null }) {
  const logoUrl = getPublicLogoUrl(tenant?.logo_path);
  if (logoUrl && tenant) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logoUrl}
        alt={`${tenant.business_name} logo`}
        className="h-8 w-8 shrink-0 rounded-lg border border-white/20 bg-white object-cover"
      />
    );
  }
  const initial = (tenant?.business_name ?? "S").trim().charAt(0).toUpperCase();
  return (
    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-xs font-bold text-[#13382C]">
      {initial}
    </span>
  );
}

export function DashboardShellClient({
  displayName,
  email,
  memberships,
  activeTenant,
  unreadNotificationsCount,
  isPlatformAdmin,
  children,
}: DashboardShellClientProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [isSwitching, startSwitching] = useTransition();

  function handleSwitchTenant(tenantId: string) {
    setSwitcherOpen(false);
    setMobileOpen(false);
    const fd = new FormData();
    fd.set("tenantId", tenantId);
    startSwitching(async () => {
      const result = await switchTenantAction(fd);
      if (result.ok) {
        router.refresh();
      }
    });
  }

  function renderNavGroup(items: NavItem[], label: string) {
    return (
      <div>
        <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-white/45">
          {label}
        </p>
        <ul className="space-y-0.5">
          {items.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center justify-between gap-2 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-[#265343] text-white"
                      : "text-white/75 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? "text-white" : "text-white/60"
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.statusHint ? (
                    <span className="text-[10px] font-normal text-white/45">
                      {item.statusHint}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#13382C] text-white">
      <div className="flex h-16 items-center justify-between px-5">
        <Link
          href="/dashboard"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 whitespace-nowrap"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white text-xs font-bold text-[#13382C]">
            SP
          </span>
          <span className="font-display text-lg font-semibold tracking-tight text-white">
            StorePilot
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/75 hover:bg-white/10 lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Business Switcher */}
      <div className="relative px-3 pb-3">
        <button
          type="button"
          disabled={isSwitching}
          onClick={() => setSwitcherOpen((prev) => !prev)}
          aria-expanded={switcherOpen}
          className="flex w-full items-center justify-between gap-2.5 rounded-xl border border-white/15 bg-white/10 px-2.5 py-2 text-left transition-colors hover:bg-white/15 disabled:opacity-60"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <BusinessInitials tenant={activeTenant} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-white">
                {activeTenant ? activeTenant.business_name : "No business yet"}
              </p>
              <p className="truncate text-xs capitalize text-white/65">
                {activeTenant
                  ? `${activeTenant.role} · ${activeTenant.base_currency}`
                  : "Set up your store"}
              </p>
            </div>
          </div>
          <ChevronDown className="h-4 w-4 shrink-0 text-white/60" />
        </button>

        {switcherOpen ? (
          <div className="absolute left-3 right-3 top-[calc(100%-0.25rem)] z-30 rounded-xl border border-slate-200 bg-white p-1.5 text-slate-900 shadow-lg">
            {memberships.length > 0 ? (
              <div className="max-h-56 overflow-y-auto">
                <p className="px-2 py-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Your businesses
                </p>
                {memberships.map((biz) => {
                  const isCurrent = biz.id === activeTenant?.id;
                  return (
                    <button
                      key={biz.id}
                      type="button"
                      onClick={() => handleSwitchTenant(biz.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm transition-colors ${
                        isCurrent
                          ? "bg-[#E8F0EC] text-[#13382C]"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{biz.business_name}</p>
                        <p className="truncate text-xs capitalize text-slate-500">
                          {biz.role} · {biz.base_currency}
                        </p>
                      </div>
                      {isCurrent ? <Check className="h-4 w-4 shrink-0 text-[#13382C]" /> : null}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="px-2 py-2 text-xs text-slate-500">
                Create your first business workspace to get started.
              </p>
            )}
            <div className="mt-1 border-t border-slate-100 pt-1">
              <Link
                href="/onboarding"
                onClick={() => {
                  setSwitcherOpen(false);
                  setMobileOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium text-[#13382C] hover:bg-[#E8F0EC]"
              >
                <Plus className="h-4 w-4 shrink-0" />
                {memberships.length > 0 ? "Create new business" : "Set up your store"}
              </Link>
            </div>
          </div>
        ) : null}
      </div>

      <nav
        className="flex-1 space-y-5 overflow-y-auto px-3 py-3"
        aria-label="Merchant navigation"
      >
        {renderNavGroup(PRIMARY_NAV, "Workspace")}
        {renderNavGroup(MANAGEMENT_NAV, "Management")}

        {isPlatformAdmin ? (
          <div className="border-t border-white/10 pt-3">
            <Link
              href="/admin"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-white/10"
            >
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />
              Platform Admin
            </Link>
          </div>
        ) : null}
      </nav>

      <div className="border-t border-white/10 p-3">
        <Link
          href="/dashboard/support"
          onClick={() => setMobileOpen(false)}
          className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
            isRouteActive(pathname, "/dashboard/support")
              ? "bg-[#265343] text-white"
              : "text-white/75 hover:bg-white/10 hover:text-white"
          }`}
        >
          <HelpCircle className="h-4 w-4 shrink-0 text-white/60" />
          Help &amp; Support
        </Link>

        <form action={logoutAction} className="mt-1">
          <button
            type="submit"
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4 shrink-0 text-white/60" />
            Sign out
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F8F6] text-[#10241D] lg:flex">
      {/* Desktop persistent deep forest-green sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-20 lg:block lg:w-64">
        {sidebarContent}
      </aside>

      {/* Mobile drawer overlay */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 h-full w-72 max-w-[85vw] bg-[#13382C]">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="min-w-0 text-sm">
              <span className="truncate font-semibold text-[#10241D]">
                {activeTenant ? activeTenant.business_name : "Merchant Workspace"}
              </span>
              {activeTenant?.primary_hostname ? (
                <span className="hidden text-slate-500 sm:inline">
                  <span className="mx-2 text-slate-300" aria-hidden="true">/</span>
                  <span className="font-mono text-xs">{activeTenant.primary_hostname}</span>
                </span>
              ) : null}
            </div>
          </div>

          <Link
            href="/dashboard/products"
            className="hidden max-w-sm flex-1 items-center gap-2 rounded-full border border-slate-200 bg-[#F6F8F6] px-4 py-2 text-xs text-slate-500 transition-colors hover:border-slate-300 md:flex"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Search products...</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/dashboard/notifications"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
              aria-label={`Notifications${
                unreadNotificationsCount > 0 ? ` (${unreadNotificationsCount} unread)` : ""
              }`}
            >
              <Bell className="h-4 w-4" />
              {unreadNotificationsCount > 0 ? (
                <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#13382C] px-1 text-[10px] font-semibold tabular-nums text-white">
                  {unreadNotificationsCount > 9 ? "9+" : unreadNotificationsCount}
                </span>
              ) : null}
            </Link>

            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((prev) => !prev)}
                aria-expanded={profileOpen}
                className="flex h-9 items-center gap-2 rounded-full border border-slate-200 bg-white px-2 text-sm text-slate-700 transition-colors hover:bg-slate-50 sm:pr-3"
              >
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#13382C] text-xs font-semibold text-white">
                  {displayName.trim().charAt(0).toUpperCase()}
                </span>
                <span className="hidden max-w-[140px] truncate text-sm font-medium text-slate-900 sm:inline">
                  {displayName}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {profileOpen ? (
                <div className="absolute right-0 top-[calc(100%+0.375rem)] z-30 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                  <div className="border-b border-slate-100 px-2.5 py-2">
                    <p className="truncate text-sm font-medium text-slate-900">{displayName}</p>
                    <p className="truncate text-xs text-slate-500">{email}</p>
                  </div>
                  <div className="mt-1 space-y-0.5">
                    <Link
                      href="/dashboard/settings/profile"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <UserCircle className="h-4 w-4 text-slate-400" />
                      Account profile
                    </Link>
                    <Link
                      href="/dashboard/settings"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <Settings className="h-4 w-4 text-slate-400" />
                      Business settings
                    </Link>
                    <Link
                      href="/dashboard/support"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <HelpCircle className="h-4 w-4 text-slate-400" />
                      Help &amp; support
                    </Link>
                    <form action={logoutAction} className="border-t border-slate-100 pt-1">
                      <button
                        type="submit"
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-red-700 hover:bg-red-50"
                      >
                        <LogOut className="h-4 w-4" />
                        Sign out
                      </button>
                    </form>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 pb-24 sm:p-6 lg:p-8 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Web-App Fixed Footer Navigation Bar */}
      <nav
        aria-label="Merchant mobile footer navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-white/10 bg-[#13382C] px-1 py-2 text-white lg:hidden"
      >
        {[
          { label: "Home", href: "/dashboard", icon: Home },
          { label: "Orders", href: "/dashboard/orders", icon: ShoppingBag },
          { label: "Products", href: "/dashboard/products", icon: Package },
          { label: "Inventory", href: "/dashboard/inventory", icon: Boxes },
        ].map((item) => {
          const Icon = item.icon;
          const active = isRouteActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-medium transition-colors ${
                active ? "bg-white/15 text-white" : "text-white/75 hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-medium text-white/75 hover:text-white"
        >
          <Menu className="h-4 w-4" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
