"use client";

import Link from "next/link";
import { ArrowRight, ShieldCheck, Truck } from "lucide-react";
import { getPublicLogoUrl } from "@/config/business";
import { type StorefrontThemeKey } from "@/config/storefront-themes";
import {
  buildStorefrontHref,
  StorefrontShell,
} from "@/components/storefront/storefront-shell";
import { StorefrontProductGrid } from "@/components/storefront/storefront-product-grid";
import type { BusinessAddress } from "@/types/database";
import type {
  PublicStorefrontCategory,
  PublicStorefrontProduct,
  StorefrontDocument,
} from "@/types/storefront";

export interface ThemeRendererProps {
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
  categories: PublicStorefrontCategory[];
  products: PublicStorefrontProduct[];
  isPreview?: boolean;
  isBuilderPreview?: boolean;
}

export function ThemeRenderer(props: ThemeRendererProps) {
  const { basePath, previewToken, themeKey, doc, categories, products, isBuilderPreview } = props;
  const heroImageUrl = doc.hero.imagePath ? getPublicLogoUrl(doc.hero.imagePath) : null;
  const ctaHref = buildStorefrontHref(basePath, doc.hero.ctaHref || "/shop", previewToken);
  const shopHref = buildStorefrontHref(basePath, "/shop", previewToken);
  const featured = products.filter((p) => p.is_featured);
  const showcaseProducts = featured.length > 0 ? featured : products.slice(0, 8);

  const preventInBuilder = (e: React.MouseEvent) => {
    if (isBuilderPreview) e.preventDefault();
  };

  /* 1. FASHION BOUTIQUE — Editorial Split Hero + Serif Display + Tall 3:4 Lookbook */
  if (themeKey === "fashion-boutique") {
    return (
      <StorefrontShell {...props}>
        {doc.sections.showHero ? (
          <section className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-5 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
            <div className="lg:col-span-6">
              {doc.hero.eyebrow ? (
                <p
                  className="text-xs font-medium uppercase tracking-[0.22em]"
                  style={{ color: doc.colors.secondary }}
                >
                  {doc.hero.eyebrow}
                </p>
              ) : null}
              <h1 className="mt-4 text-4xl font-normal leading-tight tracking-tight sm:text-5xl">
                {doc.hero.heading}
              </h1>
              <p className="mt-5 max-w-md text-base leading-relaxed opacity-75">
                {doc.hero.subheading}
              </p>
              <Link
                href={ctaHref}
                onClick={preventInBuilder}
                className="mt-8 inline-flex items-center gap-2 px-7 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: doc.colors.primary }}
              >
                {doc.hero.ctaLabel || "Explore the edit"}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="lg:col-span-6">
              <div className="aspect-[4/5] w-full overflow-hidden bg-black/5">
                {heroImageUrl ? (
                  <img
                    src={heroImageUrl}
                    alt={doc.hero.heading}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div
                    className="flex h-full w-full items-end p-8"
                    style={{ backgroundColor: `${doc.colors.secondary}22` }}
                  >
                    <p className="text-xs uppercase tracking-[0.2em] opacity-60">
                      Upload an editorial lookbook hero image
                    </p>
                  </div>
                )}
              </div>
            </div>
          </section>
        ) : null}

        {doc.sections.showCategories && categories.length > 0 ? (
          <section className="mx-auto max-w-6xl border-t border-black/10 px-5 py-12 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-xl font-normal tracking-tight">Curated Edits</h2>
              <div className="flex flex-wrap gap-6 text-xs uppercase tracking-[0.18em]">
                {categories.slice(0, 6).map((cat) => (
                  <Link
                    key={cat.slug}
                    href={buildStorefrontHref(basePath, `/categories/${cat.slug}`, previewToken)}
                    onClick={preventInBuilder}
                    className="border-b border-transparent pb-0.5 transition-colors hover:border-current"
                  >
                    {cat.name}
                  </Link>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {doc.sections.showFeaturedProducts ? (
          <section className="mx-auto max-w-6xl px-5 py-12 sm:px-6">
            <div className="mb-8 flex items-end justify-between">
              <h2 className="text-2xl font-normal tracking-tight">Selected Pieces</h2>
              <Link
                href={shopHref}
                onClick={preventInBuilder}
                className="text-xs uppercase tracking-[0.16em] underline underline-offset-4"
              >
                View all
              </Link>
            </div>
            <StorefrontProductGrid
              basePath={basePath}
              previewToken={previewToken}
              products={showcaseProducts}
              primaryColor={doc.colors.primary}
              variant="portrait"
              isBuilderPreview={isBuilderPreview}
            />
          </section>
        ) : null}

        {doc.sections.showAbout ? (
          <section className="mx-auto max-w-3xl px-5 py-16 text-center sm:px-6">
            <h2 className="text-2xl font-normal tracking-tight">{doc.about.heading}</h2>
            <p className="mt-4 text-base leading-relaxed opacity-75">{doc.about.body}</p>
          </section>
        ) : null}
      </StorefrontShell>
    );
  }

  /* 2. ELECTRONICS STORE — Bold Dark Hero Band + Spec Strip + High-Contrast Tech Grid */
  if (themeKey === "electronics-store") {
    return (
      <StorefrontShell {...props}>
        {doc.sections.showHero ? (
          <section className="bg-slate-950 text-white">
            <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-5 py-16 sm:px-6 lg:grid-cols-12">
              <div className="lg:col-span-7">
                {doc.hero.eyebrow ? (
                  <p
                    className="inline-block rounded px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-white"
                    style={{ backgroundColor: doc.colors.primary }}
                  >
                    {doc.hero.eyebrow}
                  </p>
                ) : null}
                <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl">
                  {doc.hero.heading}
                </h1>
                <p className="mt-4 max-w-xl text-base text-slate-300">{doc.hero.subheading}</p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <Link
                    href={ctaHref}
                    onClick={preventInBuilder}
                    className="inline-flex items-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90"
                    style={{ backgroundColor: doc.colors.primary }}
                  >
                    {doc.hero.ctaLabel || "Browse devices"}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
              <div className="lg:col-span-5">
                <div className="aspect-[4/3] overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
                  {heroImageUrl ? (
                    <img
                      src={heroImageUrl}
                      alt={doc.hero.heading}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center p-6 text-center font-mono text-xs text-slate-400">
                      Add a product hardware hero banner
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="border-t border-slate-800 bg-slate-900/70">
              <div className="mx-auto flex max-w-6xl flex-wrap gap-x-8 gap-y-2 px-5 py-3 text-xs text-slate-300 sm:px-6">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5" style={{ color: doc.colors.primary }} />
                  Verified genuine catalog
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Truck className="h-3.5 w-3.5" style={{ color: doc.colors.primary }} />
                  Nationwide dispatch ready
                </span>
              </div>
            </div>
          </section>
        ) : null}

        {doc.sections.showCategories && categories.length > 0 ? (
          <section className="mx-auto max-w-6xl px-5 pt-10 sm:px-6">
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <Link
                  key={cat.slug}
                  href={buildStorefrontHref(basePath, `/categories/${cat.slug}`, previewToken)}
                  onClick={preventInBuilder}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-900"
                >
                  {cat.name}
                  <span className="ml-1.5 font-mono text-[11px] text-slate-400">
                    {cat.product_count}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {doc.sections.showFeaturedProducts ? (
          <section className="mx-auto max-w-6xl px-5 py-12 sm:px-6">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold tracking-tight">Featured Tech</h2>
              <Link
                href={shopHref}
                onClick={preventInBuilder}
                className="text-xs font-semibold hover:underline"
                style={{ color: doc.colors.primary }}
              >
                All devices &rarr;
              </Link>
            </div>
            <StorefrontProductGrid
              basePath={basePath}
              previewToken={previewToken}
              products={showcaseProducts}
              primaryColor={doc.colors.primary}
              variant="tech"
              isBuilderPreview={isBuilderPreview}
            />
          </section>
        ) : null}

        {doc.sections.showAbout ? (
          <section className="mx-auto max-w-6xl px-5 py-8 sm:px-6">
            <div className="rounded-xl border border-slate-200 bg-white p-8">
              <h2 className="text-lg font-bold">{doc.about.heading}</h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
                {doc.about.body}
              </p>
            </div>
          </section>
        ) : null}
      </StorefrontShell>
    );
  }

  /* 3. BEAUTY & COSMETICS — Soft Botanical Rounded Arch Hero + 3-col Ritual Grid */
  if (themeKey === "beauty-cosmetics") {
    return (
      <StorefrontShell {...props}>
        {doc.sections.showHero ? (
          <section className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-5 py-14 sm:px-6 lg:grid-cols-2 lg:py-20">
            <div className="order-2 lg:order-1">
              {doc.hero.eyebrow ? (
                <p
                  className="text-xs font-medium uppercase tracking-[0.2em]"
                  style={{ color: doc.colors.secondary }}
                >
                  {doc.hero.eyebrow}
                </p>
              ) : null}
              <h1 className="mt-3 text-4xl font-normal leading-tight sm:text-5xl">
                {doc.hero.heading}
              </h1>
              <p className="mt-4 max-w-md text-base leading-relaxed opacity-75">
                {doc.hero.subheading}
              </p>
              <Link
                href={ctaHref}
                onClick={preventInBuilder}
                className="mt-7 inline-flex items-center gap-2 rounded-full px-7 py-3 text-sm font-medium text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: doc.colors.primary }}
              >
                {doc.hero.ctaLabel || "Shop skincare"}
              </Link>
            </div>
            <div className="order-1 lg:order-2">
              <div className="mx-auto aspect-[4/5] max-w-md overflow-hidden rounded-t-full bg-black/5">
                {heroImageUrl ? (
                  <img
                    src={heroImageUrl}
                    alt={doc.hero.heading}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div
                    className="flex h-full items-center justify-center p-10 text-center text-xs opacity-65"
                    style={{ backgroundColor: `${doc.colors.secondary}26` }}
                  >
                    Upload a soft beauty or skincare campaign image
                  </div>
                )}
              </div>
            </div>
          </section>
        ) : null}

        {doc.sections.showCategories && categories.length > 0 ? (
          <section className="mx-auto max-w-6xl px-5 py-8 sm:px-6">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {categories.slice(0, 4).map((cat) => {
                const img = cat.image_path ? getPublicLogoUrl(cat.image_path) : null;
                return (
                  <Link
                    key={cat.slug}
                    href={buildStorefrontHref(basePath, `/categories/${cat.slug}`, previewToken)}
                    onClick={preventInBuilder}
                    className="rounded-3xl bg-white/80 p-5 text-center transition-colors hover:bg-white"
                  >
                    {img ? (
                      <img
                        src={img}
                        alt={cat.name}
                        className="mx-auto mb-3 h-16 w-16 rounded-full object-cover"
                      />
                    ) : null}
                    <p className="text-sm font-medium">{cat.name}</p>
                    <p className="mt-0.5 text-xs opacity-55">{cat.product_count} item(s)</p>
                  </Link>
                );
              })}
            </div>
          </section>
        ) : null}

        {doc.sections.showFeaturedProducts ? (
          <section className="mx-auto max-w-6xl px-5 py-12 sm:px-6">
            <div className="mb-8 text-center">
              <h2 className="text-2xl font-normal">Signature Formulations</h2>
              <p className="mt-1 text-sm opacity-65">Thoughtfully curated for your daily ritual</p>
            </div>
            <StorefrontProductGrid
              basePath={basePath}
              previewToken={previewToken}
              products={showcaseProducts}
              primaryColor={doc.colors.primary}
              variant="soft"
              isBuilderPreview={isBuilderPreview}
            />
          </section>
        ) : null}

        {doc.sections.showAbout ? (
          <section className="mx-auto max-w-5xl px-5 py-10 sm:px-6">
            <div
              className="rounded-3xl p-10 text-center"
              style={{ backgroundColor: `${doc.colors.secondary}18` }}
            >
              <h2 className="text-2xl font-normal">{doc.about.heading}</h2>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed opacity-80">
                {doc.about.body}
              </p>
            </div>
          </section>
        ) : null}
      </StorefrontShell>
    );
  }

  /* 4. GROCERY & FOOD — Fresh Market Ribbon + Compact High-Density Shelf Grid */
  if (themeKey === "grocery-food") {
    return (
      <StorefrontShell {...props}>
        {doc.sections.showHero ? (
          <section
            className="mx-auto mt-6 max-w-6xl px-5 sm:px-6"
          >
            <div
              className="grid grid-cols-1 overflow-hidden rounded-2xl text-white md:grid-cols-12"
              style={{ backgroundColor: doc.colors.primary }}
            >
              <div className="flex flex-col justify-center p-8 md:col-span-7 md:p-12">
                {doc.hero.eyebrow ? (
                  <p className="text-xs font-semibold uppercase tracking-wider text-white/85">
                    {doc.hero.eyebrow}
                  </p>
                ) : null}
                <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
                  {doc.hero.heading}
                </h1>
                <p className="mt-3 max-w-md text-sm text-white/90">{doc.hero.subheading}</p>
                <div className="mt-6">
                  <Link
                    href={ctaHref}
                    onClick={preventInBuilder}
                    className="inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-slate-950"
                    style={{ backgroundColor: doc.colors.secondary === doc.colors.primary ? "#FDE047" : "#FFFFFF" }}
                  >
                    {doc.hero.ctaLabel || "Shop market"}
                  </Link>
                </div>
              </div>
              <div className="min-h-[200px] bg-black/15 md:col-span-5">
                {heroImageUrl ? (
                  <img
                    src={heroImageUrl}
                    alt={doc.hero.heading}
                    className="h-full w-full object-cover"
                  />
                ) : null}
              </div>
            </div>
          </section>
        ) : null}

        {doc.sections.showCategories && categories.length > 0 ? (
          <section className="mx-auto max-w-6xl px-5 pt-8 sm:px-6">
            <h2 className="mb-3 text-sm font-semibold">Shop by aisle</h2>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <Link
                  key={cat.slug}
                  href={buildStorefrontHref(basePath, `/categories/${cat.slug}`, previewToken)}
                  onClick={preventInBuilder}
                  className="rounded-lg border border-black/10 bg-white px-3.5 py-2 text-xs font-medium hover:border-black/30"
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {doc.sections.showFeaturedProducts ? (
          <section className="mx-auto max-w-6xl px-5 py-10 sm:px-6">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-xl font-bold tracking-tight">Pantry Picks</h2>
              <Link
                href={shopHref}
                onClick={preventInBuilder}
                className="text-xs font-semibold hover:underline"
                style={{ color: doc.colors.primary }}
              >
                See full market &rarr;
              </Link>
            </div>
            <StorefrontProductGrid
              basePath={basePath}
              previewToken={previewToken}
              products={showcaseProducts}
              primaryColor={doc.colors.primary}
              variant="compact"
              isBuilderPreview={isBuilderPreview}
            />
          </section>
        ) : null}

        {doc.sections.showAbout ? (
          <section className="mx-auto max-w-6xl px-5 py-8 sm:px-6">
            <div className="rounded-xl border border-black/10 bg-white p-6">
              <h2 className="text-base font-bold">{doc.about.heading}</h2>
              <p className="mt-2 max-w-2xl text-sm opacity-75">{doc.about.body}</p>
            </div>
          </section>
        ) : null}
      </StorefrontShell>
    );
  }

  /* 5. GENERAL RETAIL — Classic Department-Store Category Wall + Promo + Showcase */
  if (themeKey === "general-retail") {
    return (
      <StorefrontShell {...props}>
        {doc.sections.showHero ? (
          <section className="relative overflow-hidden border-b border-black/10 bg-slate-900 text-white">
            {heroImageUrl ? (
              <img
                src={heroImageUrl}
                alt={doc.hero.heading}
                className="absolute inset-0 h-full w-full object-cover opacity-45"
              />
            ) : null}
            <div className="relative mx-auto max-w-6xl px-5 py-20 sm:px-6">
              {doc.hero.eyebrow ? (
                <p className="text-xs font-semibold uppercase tracking-widest text-white/80">
                  {doc.hero.eyebrow}
                </p>
              ) : null}
              <h1 className="mt-3 max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">
                {doc.hero.heading}
              </h1>
              <p className="mt-4 max-w-xl text-base text-white/85">{doc.hero.subheading}</p>
              <Link
                href={ctaHref}
                onClick={preventInBuilder}
                className="mt-7 inline-flex items-center gap-2 rounded-lg px-6 py-3 text-sm font-semibold text-white"
                style={{ backgroundColor: doc.colors.primary }}
              >
                {doc.hero.ctaLabel || "Start shopping"}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </section>
        ) : null}

        {doc.sections.showCategories && categories.length > 0 ? (
          <section className="mx-auto max-w-6xl px-5 py-12 sm:px-6">
            <h2 className="mb-5 text-xl font-semibold">Shop by Department</h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {categories.slice(0, 6).map((cat) => {
                const img = cat.image_path ? getPublicLogoUrl(cat.image_path) : null;
                return (
                  <Link
                    key={cat.slug}
                    href={buildStorefrontHref(basePath, `/categories/${cat.slug}`, previewToken)}
                    onClick={preventInBuilder}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-400"
                  >
                    <div className="aspect-square bg-slate-100">
                      {img ? (
                        <img src={img} alt={cat.name} className="h-full w-full object-cover" />
                      ) : null}
                    </div>
                    <p className="p-3 text-center text-xs font-semibold">{cat.name}</p>
                  </Link>
                );
              })}
            </div>
          </section>
        ) : null}

        {doc.sections.showFeaturedProducts ? (
          <section className="mx-auto max-w-6xl px-5 py-8 sm:px-6">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-semibold">Featured Products</h2>
              <Link
                href={shopHref}
                onClick={preventInBuilder}
                className="text-sm font-medium underline underline-offset-4"
              >
                Browse catalogue
              </Link>
            </div>
            <StorefrontProductGrid
              basePath={basePath}
              previewToken={previewToken}
              products={showcaseProducts}
              primaryColor={doc.colors.primary}
              variant="retail"
              isBuilderPreview={isBuilderPreview}
            />
          </section>
        ) : null}

        {doc.sections.showAbout ? (
          <section className="mx-auto max-w-6xl px-5 py-12 sm:px-6">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-8">
              <h2 className="text-lg font-semibold">{doc.about.heading}</h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
                {doc.about.body}
              </p>
            </div>
          </section>
        ) : null}
      </StorefrontShell>
    );
  }

  /* 6. MODERN MINIMAL (default) — Crisp Swiss Whitespace + Architectural 4-Col Grid */
  return (
    <StorefrontShell {...props}>
      {doc.sections.showHero ? (
        <section className="mx-auto max-w-6xl px-5 py-16 sm:px-6 lg:py-24">
          <div className="max-w-2xl">
            {doc.hero.eyebrow ? (
              <p className="text-xs font-medium uppercase tracking-[0.2em] opacity-55">
                {doc.hero.eyebrow}
              </p>
            ) : null}
            <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">
              {doc.hero.heading}
            </h1>
            <p className="mt-4 text-base leading-relaxed opacity-70">{doc.hero.subheading}</p>
            <Link
              href={ctaHref}
              onClick={preventInBuilder}
              className="mt-8 inline-flex items-center gap-2 rounded-md px-6 py-3 text-sm font-medium text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: doc.colors.primary }}
            >
              {doc.hero.ctaLabel || "Shop collection"}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          {heroImageUrl ? (
            <div className="mt-12 aspect-[21/9] w-full overflow-hidden rounded-xl bg-black/5">
              <img
                src={heroImageUrl}
                alt={doc.hero.heading}
                className="h-full w-full object-cover"
              />
            </div>
          ) : null}
        </section>
      ) : null}

      {doc.sections.showCategories && categories.length > 0 ? (
        <section className="mx-auto max-w-6xl border-t border-black/10 px-5 py-10 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            {categories.map((cat) => (
              <Link
                key={cat.slug}
                href={buildStorefrontHref(basePath, `/categories/${cat.slug}`, previewToken)}
                onClick={preventInBuilder}
                className="rounded-md border border-black/15 px-3.5 py-1.5 text-xs font-medium hover:border-black/40"
              >
                {cat.name}
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {doc.sections.showFeaturedProducts ? (
        <section className="mx-auto max-w-6xl px-5 py-10 sm:px-6">
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-lg font-semibold tracking-tight">Products</h2>
            <Link
              href={shopHref}
              onClick={preventInBuilder}
              className="text-xs font-medium underline underline-offset-4"
            >
              Shop all
            </Link>
          </div>
          <StorefrontProductGrid
            basePath={basePath}
            previewToken={previewToken}
            products={showcaseProducts}
            primaryColor={doc.colors.primary}
            variant="minimal"
            isBuilderPreview={isBuilderPreview}
          />
        </section>
      ) : null}

      {doc.sections.showAbout ? (
        <section className="mx-auto max-w-6xl border-t border-black/10 px-5 py-14 sm:px-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
            <h2 className="text-lg font-semibold tracking-tight md:col-span-4">
              {doc.about.heading}
            </h2>
            <p className="text-sm leading-relaxed opacity-75 md:col-span-8">{doc.about.body}</p>
          </div>
        </section>
      ) : null}
    </StorefrontShell>
  );
}
