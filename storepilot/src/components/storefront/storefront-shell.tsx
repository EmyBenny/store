"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Grid2x2, Home, Mail, Menu, PackageCheck, Search, ShoppingCart, X } from "lucide-react";
import { getPublicLogoUrl } from "@/config/business";
import {
  getThemeFontFamily,
  STOREFRONT_THEMES,
  type StorefrontThemeKey,
} from "@/config/storefront-themes";
import type { BusinessAddress } from "@/types/database";
import type { StorefrontDocument } from "@/types/storefront";

export interface StorefrontShellProps {
  basePath: string;
  previewToken?: string | null;
  storeName: string;
  businessName: string;
  logoPath?: string | null;
  supportEmail?: string | null;
  contactPhone?: string | null;
  address?: BusinessAddress | null;
  themeKey: StorefrontThemeKey;
  doc: StorefrontDocument;
  isPreview?: boolean;
  isBuilderPreview?: boolean;
  children: ReactNode;
}

export function buildStorefrontHref(basePath: string, subPath: string, previewToken?: string | null): string {
  const cleanSub = subPath.startsWith("/") ? subPath : `/${subPath}`;
  const path = cleanSub === "/" ? basePath : `${basePath}${cleanSub}`;
  if (previewToken) {
    return `${path}?preview=${encodeURIComponent(previewToken)}`;
  }
  return path;
}

function sanitizeSafeExternalUrl(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  try {
    const u = new URL(t);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export function StorefrontShell({
  basePath,
  previewToken,
  storeName,
  businessName,
  logoPath,
  supportEmail,
  contactPhone,
  address,
  themeKey,
  doc,
  isPreview,
  isBuilderPreview,
  children,
}: StorefrontShellProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const preset = STOREFRONT_THEMES[themeKey] ?? STOREFRONT_THEMES["modern-minimal"];
  const fontFamily = getThemeFontFamily(doc.font);
  const logoUrl = logoPath ? getPublicLogoUrl(logoPath) : null;
  const isTech = themeKey === "electronics-store";
  const footerNavBg = isTech ? "#0F172A" : doc.colors.primary;

  const navItems = [
    { label: "Home", href: buildStorefrontHref(basePath, "/", previewToken) },
    { label: "Shop", href: buildStorefrontHref(basePath, "/shop", previewToken) },
    { label: "Orders", href: buildStorefrontHref(basePath, "/orders", previewToken) },
    { label: "About", href: buildStorefrontHref(basePath, "/about", previewToken) },
    { label: "Contact", href: buildStorefrontHref(basePath, "/contact", previewToken) },
  ];

  const socialItems = [
    { label: "Instagram", href: sanitizeSafeExternalUrl(doc.socialLinks.instagram) },
    { label: "Facebook", href: sanitizeSafeExternalUrl(doc.socialLinks.facebook) },
    { label: "X", href: sanitizeSafeExternalUrl(doc.socialLinks.x) },
    { label: "TikTok", href: sanitizeSafeExternalUrl(doc.socialLinks.tiktok) },
    {
      label: "WhatsApp",
      href: doc.socialLinks.whatsapp.trim()
        ? `https://wa.me/${doc.socialLinks.whatsapp.replace(/[^0-9]/g, "")}`
        : null,
    },
  ].filter((item): item is { label: string; href: string } => Boolean(item.href));

  const formattedAddress = [
    address?.line1,
    address?.city,
    address?.state,
    address?.country,
  ]
    .filter(Boolean)
    .join(", ");

  const mobileNavItems = [
    { label: "Store", path: "/", icon: Home },
    { label: "Shop", path: "/shop", icon: Grid2x2 },
    { label: "Cart", path: "/cart", icon: ShoppingCart },
    { label: "Orders", path: "/orders", icon: PackageCheck },
    { label: "Contact", path: "/contact", icon: Mail },
  ];

  return (
    <div
      className={isBuilderPreview ? "flex min-h-[600px] flex-col" : "flex min-h-screen flex-col"}
      style={{
        backgroundColor: doc.colors.background,
        color: preset.defaultColors.text,
        fontFamily,
      }}
    >
      {isPreview && !isBuilderPreview ? (
        <div className="bg-amber-500 px-4 py-1.5 text-center text-xs font-medium text-slate-950">
          Private draft preview — not publicly indexed by search engines.
        </div>
      ) : null}

      {doc.sections.showPromoBanner && doc.promoBanner.text.trim() ? (
        <div
          className="px-4 py-2 text-center text-xs font-medium text-white"
          style={{ backgroundColor: footerNavBg }}
        >
          <span>{doc.promoBanner.text}</span>
          {doc.promoBanner.subtext.trim() ? (
            <span className="ml-2 opacity-85">{doc.promoBanner.subtext}</span>
          ) : null}
        </div>
      ) : null}

      <header
        className={`sticky top-0 z-20 border-b backdrop-blur-sm ${
          isTech
            ? "border-slate-800 bg-slate-950/95 text-white"
            : "border-black/10 bg-white/95 text-slate-900"
        }`}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-6">
          <Link
            href={buildStorefrontHref(basePath, "/", previewToken)}
            onClick={(e) => {
              if (isBuilderPreview) e.preventDefault();
            }}
            className="flex items-center gap-2.5 shrink-0"
          >
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={storeName}
                className="h-8 w-8 rounded-lg object-cover"
              />
            ) : (
              <span
                className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-white"
                style={{ backgroundColor: footerNavBg }}
              >
                {storeName.slice(0, 1).toUpperCase()}
              </span>
            )}
            <span className="text-base font-semibold tracking-tight">{storeName}</span>
          </Link>

          <form
            action={`${basePath}/shop`}
            method="get"
            onSubmit={(e) => {
              if (isBuilderPreview) e.preventDefault();
            }}
            className="hidden max-w-sm flex-1 items-center gap-2 rounded-full border border-black/10 bg-black/[0.03] px-3.5 py-1.5 md:flex"
          >
            {previewToken ? <input type="hidden" name="preview" value={previewToken} /> : null}
            <Search className="h-3.5 w-3.5 opacity-45" />
            <input
              type="search"
              name="q"
              placeholder="Search products..."
              className="w-full bg-transparent text-xs focus:outline-none"
            />
          </form>

          <nav className="hidden items-center gap-6 md:flex">
            {navItems.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={(e) => {
                  if (isBuilderPreview) e.preventDefault();
                }}
                className={`text-sm font-medium transition-opacity hover:opacity-75 ${
                  isTech ? "text-slate-200" : "text-slate-700"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href={buildStorefrontHref(basePath, "/cart", previewToken)}
              onClick={(e) => {
                if (isBuilderPreview) e.preventDefault();
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                isTech
                  ? "border-slate-700 text-slate-100 hover:bg-slate-800"
                  : "border-black/15 text-slate-800 hover:bg-black/5"
              }`}
              aria-label="Shopping cart"
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Cart</span>
            </Link>

            <button
              type="button"
              className="rounded-xl border border-black/10 p-2 md:hidden"
              aria-label="Toggle navigation"
              onClick={() => setMenuOpen((o) => !o)}
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {menuOpen ? (
          <nav
            className={`border-t px-5 py-3 md:hidden ${
              isTech ? "border-slate-800 bg-slate-950" : "border-black/10 bg-white"
            }`}
          >
            <div className="flex flex-col gap-2">
              {navItems.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={(e) => {
                    if (isBuilderPreview) e.preventDefault();
                    setMenuOpen(false);
                  }}
                  className="py-1.5 text-sm font-medium"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </nav>
        ) : null}
      </header>

      <main className={`flex-1 ${isBuilderPreview ? "" : "pb-20 md:pb-0"}`}>{children}</main>

      <footer
        className={`mt-16 border-t ${
          isTech
            ? "border-slate-800 bg-slate-950 text-slate-200"
            : "border-black/10 bg-white text-slate-800"
        }`}
      >
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-5 py-12 sm:px-6 md:grid-cols-4">
          <div className="md:col-span-2">
            <p className="text-base font-semibold">{storeName}</p>
            {doc.footer.tagline.trim() ? (
              <p className={`mt-2 max-w-md text-sm ${isTech ? "text-slate-400" : "text-slate-600"}`}>
                {doc.footer.tagline}
              </p>
            ) : null}
            {supportEmail || contactPhone || formattedAddress ? (
              <div className={`mt-4 space-y-1 text-xs ${isTech ? "text-slate-400" : "text-slate-600"}`}>
                {supportEmail ? <p>{supportEmail}</p> : null}
                {contactPhone ? <p>{contactPhone}</p> : null}
                {formattedAddress ? <p>{formattedAddress}</p> : null}
              </div>
            ) : null}
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider opacity-70">Store</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link
                  href={buildStorefrontHref(basePath, "/shop", previewToken)}
                  onClick={(e) => isBuilderPreview && e.preventDefault()}
                  className="hover:underline"
                >
                  Shop All
                </Link>
              </li>
              <li>
                <Link
                  href={buildStorefrontHref(basePath, "/about", previewToken)}
                  onClick={(e) => isBuilderPreview && e.preventDefault()}
                  className="hover:underline"
                >
                  About
                </Link>
              </li>
              <li>
                <Link
                  href={buildStorefrontHref(basePath, "/contact", previewToken)}
                  onClick={(e) => isBuilderPreview && e.preventDefault()}
                  className="hover:underline"
                >
                  Contact
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider opacity-70">Policies</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link
                  href={buildStorefrontHref(basePath, "/privacy", previewToken)}
                  onClick={(e) => isBuilderPreview && e.preventDefault()}
                  className="hover:underline"
                >
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  href={buildStorefrontHref(basePath, "/terms", previewToken)}
                  onClick={(e) => isBuilderPreview && e.preventDefault()}
                  className="hover:underline"
                >
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link
                  href={buildStorefrontHref(basePath, "/shipping", previewToken)}
                  onClick={(e) => isBuilderPreview && e.preventDefault()}
                  className="hover:underline"
                >
                  Shipping &amp; Returns
                </Link>
              </li>
            </ul>
            {socialItems.length > 0 ? (
              <div className="mt-4 flex flex-wrap gap-3 text-xs">
                {socialItems.map((s) => (
                  <a
                    key={s.label}
                    href={s.href}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="underline underline-offset-4 opacity-80 hover:opacity-100"
                  >
                    {s.label}
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        <div
          className={`border-t px-5 py-4 text-center text-xs ${
            isTech ? "border-slate-800 text-slate-400" : "border-black/10 text-slate-500"
          } ${isBuilderPreview ? "" : "pb-20 md:pb-4"}`}
        >
          {doc.footer.copyright || `© ${new Date().getFullYear()} ${businessName}`}
        </div>
      </footer>

      {/* Storefront Mobile Web-App Fixed Footer Navigation Bar */}
      {!isBuilderPreview ? (
        <nav
          aria-label="Storefront mobile navigation"
          className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-white/10 px-1 py-2 text-white md:hidden"
          style={{ backgroundColor: footerNavBg }}
        >
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            const href = buildStorefrontHref(basePath, item.path, previewToken);
            const active =
              item.path === "/"
                ? pathname === basePath || pathname === `${basePath}/`
                : Boolean(pathname?.startsWith(`${basePath}${item.path}`));
            return (
              <Link
                key={item.label}
                href={href}
                className={`flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-medium transition-colors ${
                  active ? "bg-white/15 text-white" : "text-white/75 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}
