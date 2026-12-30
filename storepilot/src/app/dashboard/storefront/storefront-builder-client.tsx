"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ExternalLink,
  Eye,
  Globe,
  Link2,
  Monitor,
  Palette,
  PauseCircle,
  Save,
  Smartphone,
  Upload,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ThemeRenderer } from "@/components/storefront/theme-renderer";
import {
  STOREFRONT_FONT_OPTIONS,
  STOREFRONT_THEME_LIST,
  STOREFRONT_THEMES,
  type StorefrontFontKey,
  type StorefrontThemeKey,
} from "@/config/storefront-themes";
import {
  createPreviewLinkAction,
  publishStorefrontAction,
  saveStorefrontDraftAction,
  unpublishStorefrontAction,
  uploadStorefrontAssetAction,
} from "@/modules/storefront/actions";
import type { ActionResult } from "@/types/auth";
import type { BusinessAddress } from "@/types/database";
import type {
  PublicStorefrontCategory,
  PublicStorefrontProduct,
  StorefrontDocument,
  StorefrontPublicationStatus,
} from "@/types/storefront";

interface StorefrontBuilderClientProps {
  tenantId: string;
  storeId: string;
  storeName: string;
  businessName: string;
  subdomain: string;
  logoPath: string | null;
  supportEmail: string | null;
  contactPhone: string | null;
  address: BusinessAddress | null;
  canEdit: boolean;
  canPublish: boolean;
  publicationStatus: StorefrontPublicationStatus;
  publishedVersion: number;
  initialThemeKey: StorefrontThemeKey;
  initialDoc: StorefrontDocument;
  initialSeoTitle: string;
  initialSeoDescription: string;
  initialFaviconPath: string | null;
  previewCategories: PublicStorefrontCategory[];
  previewProducts: PublicStorefrontProduct[];
}

export function StorefrontBuilderClient({
  tenantId,
  storeId,
  storeName,
  businessName,
  subdomain,
  logoPath,
  supportEmail,
  contactPhone,
  address,
  canEdit,
  canPublish,
  publicationStatus,
  publishedVersion,
  initialThemeKey,
  initialDoc,
  initialSeoTitle,
  initialSeoDescription,
  initialFaviconPath,
  previewCategories,
  previewProducts,
}: StorefrontBuilderClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");
  const [activeTab, setActiveTab] = useState<"theme" | "content" | "footer" | "policies" | "seo">("theme");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [themeKey, setThemeKey] = useState<StorefrontThemeKey>(initialThemeKey);
  const [doc, setDoc] = useState<StorefrontDocument>(initialDoc);
  const [seoTitle, setSeoTitle] = useState(initialSeoTitle);
  const [seoDescription, setSeoDescription] = useState(initialSeoDescription);
  const [faviconPath, setFaviconPath] = useState<string | null>(initialFaviconPath);

  function selectTheme(nextKey: StorefrontThemeKey) {
    const preset = STOREFRONT_THEMES[nextKey];
    setThemeKey(nextKey);
    setDoc((prev) => ({
      ...prev,
      colors: {
        primary: preset.defaultColors.primary,
        secondary: preset.defaultColors.secondary,
        background: preset.defaultColors.background,
      },
      font: preset.defaultFont,
    }));
  }

  function buildDraftFormData(): FormData {
    const fd = new FormData();
    fd.set("tenantId", tenantId);
    fd.set("storeId", storeId);
    fd.set("themeKey", themeKey);
    fd.set("seoTitle", seoTitle);
    fd.set("seoDescription", seoDescription);
    fd.set("primaryColor", doc.colors.primary);
    fd.set("secondaryColor", doc.colors.secondary);
    fd.set("backgroundColor", doc.colors.background);
    fd.set("font", doc.font);
    if (doc.sections.showHero) fd.set("showHero", "on");
    if (doc.sections.showPromoBanner) fd.set("showPromoBanner", "on");
    if (doc.sections.showCategories) fd.set("showCategories", "on");
    if (doc.sections.showFeaturedProducts) fd.set("showFeaturedProducts", "on");
    if (doc.sections.showAbout) fd.set("showAbout", "on");
    fd.set("heroEyebrow", doc.hero.eyebrow);
    fd.set("heroHeading", doc.hero.heading);
    fd.set("heroSubheading", doc.hero.subheading);
    fd.set("heroCtaLabel", doc.hero.ctaLabel);
    fd.set("heroCtaHref", doc.hero.ctaHref);
    fd.set("promoText", doc.promoBanner.text);
    fd.set("promoSubtext", doc.promoBanner.subtext);
    fd.set("aboutHeading", doc.about.heading);
    fd.set("aboutBody", doc.about.body);
    fd.set("instagram", doc.socialLinks.instagram);
    fd.set("facebook", doc.socialLinks.facebook);
    fd.set("x", doc.socialLinks.x);
    fd.set("tiktok", doc.socialLinks.tiktok);
    fd.set("whatsapp", doc.socialLinks.whatsapp);
    fd.set("footerTagline", doc.footer.tagline);
    fd.set("footerCopyright", doc.footer.copyright);
    fd.set("policyPrivacy", doc.policies.privacy);
    fd.set("policyTerms", doc.policies.terms);
    fd.set("policyShippingReturns", doc.policies.shippingReturns);
    return fd;
  }

  function handleSaveDraft() {
    setFeedback(null);
    startTransition(async () => {
      const res = await saveStorefrontDraftAction(null, buildDraftFormData());
      setFeedback(res);
      if (res.ok) router.refresh();
    });
  }

  function handlePublish() {
    setFeedback(null);
    startTransition(async () => {
      const draftRes = await saveStorefrontDraftAction(null, buildDraftFormData());
      if (!draftRes.ok) {
        setFeedback(draftRes);
        return;
      }
      const fd = new FormData();
      fd.set("storeId", storeId);
      const res = await publishStorefrontAction(fd);
      setFeedback(res);
      if (res.ok) router.refresh();
    });
  }

  function handleUnpublish(targetStatus: "paused" | "draft") {
    setFeedback(null);
    const fd = new FormData();
    fd.set("storeId", storeId);
    fd.set("targetStatus", targetStatus);
    startTransition(async () => {
      const res = await unpublishStorefrontAction(fd);
      setFeedback(res);
      if (res.ok) router.refresh();
    });
  }

  function handleCreatePreviewLink() {
    setFeedback(null);
    const fd = new FormData();
    fd.set("storeId", storeId);
    fd.set("subdomain", subdomain);
    startTransition(async () => {
      const res = await createPreviewLinkAction(fd);
      setFeedback({ ok: res.ok, message: res.message });
      if (res.ok && res.data?.previewPath) {
        setPreviewUrl(res.data.previewPath);
      }
    });
  }

  function handleAssetUpload(kind: "hero" | "favicon", file: File | null) {
    if (!file) return;
    setFeedback(null);
    const fd = new FormData();
    fd.set("tenantId", tenantId);
    fd.set("storeId", storeId);
    fd.set("kind", kind);
    fd.set("file", file);
    startTransition(async () => {
      const res = await uploadStorefrontAssetAction(fd);
      setFeedback({ ok: res.ok, message: res.message });
      if (res.ok && res.data?.path) {
        if (kind === "hero") {
          setDoc((prev) => ({ ...prev, hero: { ...prev.hero, imagePath: res.data!.path } }));
        } else {
          setFaviconPath(res.data.path);
        }
        router.refresh();
      }
    });
  }

  const inputClass =
    "mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:bg-slate-50";
  const labelClass = "block text-xs font-medium text-slate-700";

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-semibold text-slate-900">{storeName}</span>
            <span
              className={`rounded px-2 py-0.5 text-[11px] font-medium capitalize ${
                publicationStatus === "published"
                  ? "bg-emerald-50 text-emerald-700"
                  : publicationStatus === "paused"
                    ? "bg-amber-50 text-amber-700"
                    : "bg-slate-100 text-slate-700"
              }`}
            >
              {publicationStatus}
            </span>
            {publishedVersion > 0 ? (
              <span className="font-mono text-[11px] text-slate-500">v{publishedVersion}</span>
            ) : null}
          </div>
          <p className="font-mono text-xs text-slate-500">/sites/{subdomain}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit ? (
            <Button type="button" variant="secondary" size="sm" disabled={isPending} onClick={handleCreatePreviewLink}>
              <Link2 className="mr-1.5 h-3.5 w-3.5" />
              24h preview link
            </Button>
          ) : null}
          {canEdit ? (
            <Button type="button" variant="secondary" size="sm" disabled={isPending} onClick={handleSaveDraft}>
              <Save className="mr-1.5 h-3.5 w-3.5" />
              Save draft
            </Button>
          ) : null}
          {canPublish && publicationStatus === "published" ? (
            <Button type="button" variant="secondary" size="sm" disabled={isPending} onClick={() => handleUnpublish("paused")}>
              <PauseCircle className="mr-1.5 h-3.5 w-3.5" />
              Pause
            </Button>
          ) : null}
          {canPublish ? (
            <Button type="button" size="sm" disabled={isPending} onClick={handlePublish}>
              <Globe className="mr-1.5 h-3.5 w-3.5" />
              {publicationStatus === "published" ? "Publish updates" : "Publish live"}
            </Button>
          ) : null}
          {publicationStatus === "published" ? (
            <a
              href={`/sites/${encodeURIComponent(subdomain)}`}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open live
            </a>
          ) : null}
        </div>
      </div>

      {feedback?.message ? (
        <Alert tone={feedback.ok ? "success" : "error"}>{feedback.message}</Alert>
      ) : null}

      {previewUrl ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <div className="min-w-0 truncate">
            <span className="font-semibold">Private preview ready: </span>
            <code className="font-mono">{previewUrl}</code>
          </div>
          <a
            href={previewUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex shrink-0 items-center gap-1 font-semibold underline underline-offset-4"
          >
            <Eye className="h-3.5 w-3.5" /> Open preview
          </a>
        </div>
      ) : null}

      {/* Split Builder + Live Visual Preview */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Editor Panel */}
        <aside className="rounded-xl border border-slate-200 bg-white xl:col-span-4">
          <div className="flex flex-wrap border-b border-slate-200 px-2 pt-2">
            {(
              [
                ["theme", "Theme"],
                ["content", "Content"],
                ["footer", "Social"],
                ["policies", "Policies"],
                ["seo", "SEO"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`border-b-2 px-3 py-2.5 text-xs font-medium transition-colors ${
                  activeTab === key
                    ? "border-slate-900 text-slate-900"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="max-h-[720px] space-y-5 overflow-y-auto p-5">
            {activeTab === "theme" ? (
              <>
                <div>
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <Palette className="h-3.5 w-3.5" /> Storefront Themes
                  </h3>
                  <div className="mt-3 grid grid-cols-1 gap-2.5">
                    {STOREFRONT_THEME_LIST.map((preset) => {
                      const active = themeKey === preset.key;
                      return (
                        <button
                          key={preset.key}
                          type="button"
                          disabled={!canEdit}
                          onClick={() => selectTheme(preset.key)}
                          className={`flex items-start justify-between gap-3 rounded-lg border p-3 text-left transition-colors ${
                            active
                              ? "border-slate-900 bg-slate-50"
                              : "border-slate-200 hover:border-slate-300"
                          }`}
                        >
                          <div>
                            <p className="text-sm font-semibold text-slate-900">{preset.name}</p>
                            <p className="mt-0.5 text-xs text-slate-500">{preset.tagline}</p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <span
                              className="h-4 w-4 rounded-full border border-black/10"
                              style={{ backgroundColor: preset.defaultColors.primary }}
                            />
                            {active ? <Check className="ml-1 h-4 w-4 text-slate-900" /> : null}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 border-t border-slate-100 pt-4">
                  <div>
                    <label className={labelClass}>Primary</label>
                    <input
                      type="color"
                      disabled={!canEdit}
                      value={doc.colors.primary}
                      onChange={(e) =>
                        setDoc((p) => ({ ...p, colors: { ...p.colors, primary: e.target.value } }))
                      }
                      className="mt-1.5 h-9 w-full cursor-pointer rounded border border-slate-200 p-0.5"
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Secondary</label>
                    <input
                      type="color"
                      disabled={!canEdit}
                      value={doc.colors.secondary}
                      onChange={(e) =>
                        setDoc((p) => ({ ...p, colors: { ...p.colors, secondary: e.target.value } }))
                      }
                      className="mt-1.5 h-9 w-full cursor-pointer rounded border border-slate-200 p-0.5"
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Background</label>
                    <input
                      type="color"
                      disabled={!canEdit}
                      value={doc.colors.background}
                      onChange={(e) =>
                        setDoc((p) => ({ ...p, colors: { ...p.colors, background: e.target.value } }))
                      }
                      className="mt-1.5 h-9 w-full cursor-pointer rounded border border-slate-200 p-0.5"
                    />
                  </div>
                </div>

                <div>
                  <label className={labelClass}>Typography</label>
                  <select
                    disabled={!canEdit}
                    value={doc.font}
                    onChange={(e) =>
                      setDoc((p) => ({ ...p, font: e.target.value as StorefrontFontKey }))
                    }
                    className={inputClass}
                  >
                    {STOREFRONT_FONT_OPTIONS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2.5 border-t border-slate-100 pt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Visible Sections
                  </h3>
                  {(
                    [
                      ["showPromoBanner", "Promo announcement bar"],
                      ["showHero", "Hero section"],
                      ["showCategories", "Categories strip"],
                      ["showFeaturedProducts", "Featured products grid"],
                      ["showAbout", "About brand section"],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2.5 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={doc.sections[key]}
                        onChange={(e) =>
                          setDoc((p) => ({
                            ...p,
                            sections: { ...p.sections, [key]: e.target.checked },
                          }))
                        }
                        className="h-4 w-4 rounded border-slate-300 text-slate-900"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </>
            ) : null}

            {activeTab === "content" ? (
              <div className="space-y-4">
                <div>
                  <label className={labelClass}>Hero eyebrow</label>
                  <input
                    disabled={!canEdit}
                    value={doc.hero.eyebrow}
                    onChange={(e) => setDoc((p) => ({ ...p, hero: { ...p.hero, eyebrow: e.target.value } }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Hero heading</label>
                  <input
                    disabled={!canEdit}
                    value={doc.hero.heading}
                    onChange={(e) => setDoc((p) => ({ ...p, hero: { ...p.hero, heading: e.target.value } }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Hero subheading</label>
                  <textarea
                    rows={2}
                    disabled={!canEdit}
                    value={doc.hero.subheading}
                    onChange={(e) =>
                      setDoc((p) => ({ ...p, hero: { ...p.hero, subheading: e.target.value } }))
                    }
                    className={inputClass}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>CTA label</label>
                    <input
                      disabled={!canEdit}
                      value={doc.hero.ctaLabel}
                      onChange={(e) =>
                        setDoc((p) => ({ ...p, hero: { ...p.hero, ctaLabel: e.target.value } }))
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>CTA link</label>
                    <input
                      disabled={!canEdit}
                      value={doc.hero.ctaHref}
                      onChange={(e) =>
                        setDoc((p) => ({ ...p, hero: { ...p.hero, ctaHref: e.target.value } }))
                      }
                      placeholder="/shop"
                      className={`${inputClass} font-mono text-xs`}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelClass}>Hero banner image</label>
                  <label className="mt-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
                    <Upload className="h-3.5 w-3.5" />
                    {doc.hero.imagePath ? "Replace hero image" : "Upload hero image"}
                    <input
                      type="file"
                      className="hidden"
                      disabled={!canEdit || isPending}
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      onChange={(e) => handleAssetUpload("hero", e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <label className={labelClass}>Promo banner text</label>
                  <input
                    disabled={!canEdit}
                    value={doc.promoBanner.text}
                    onChange={(e) =>
                      setDoc((p) => ({
                        ...p,
                        promoBanner: { ...p.promoBanner, text: e.target.value },
                      }))
                    }
                    placeholder="Optional announcement"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Promo subtext</label>
                  <input
                    disabled={!canEdit}
                    value={doc.promoBanner.subtext}
                    onChange={(e) =>
                      setDoc((p) => ({
                        ...p,
                        promoBanner: { ...p.promoBanner, subtext: e.target.value },
                      }))
                    }
                    className={inputClass}
                  />
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <label className={labelClass}>About heading</label>
                  <input
                    disabled={!canEdit}
                    value={doc.about.heading}
                    onChange={(e) =>
                      setDoc((p) => ({ ...p, about: { ...p.about, heading: e.target.value } }))
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>About story</label>
                  <textarea
                    rows={4}
                    disabled={!canEdit}
                    value={doc.about.body}
                    onChange={(e) =>
                      setDoc((p) => ({ ...p, about: { ...p.about, body: e.target.value } }))
                    }
                    className={inputClass}
                  />
                </div>
              </div>
            ) : null}

            {activeTab === "footer" ? (
              <div className="space-y-4">
                <div>
                  <label className={labelClass}>Footer tagline</label>
                  <input
                    disabled={!canEdit}
                    value={doc.footer.tagline}
                    onChange={(e) =>
                      setDoc((p) => ({ ...p, footer: { ...p.footer, tagline: e.target.value } }))
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Copyright line</label>
                  <input
                    disabled={!canEdit}
                    value={doc.footer.copyright}
                    onChange={(e) =>
                      setDoc((p) => ({ ...p, footer: { ...p.footer, copyright: e.target.value } }))
                    }
                    className={inputClass}
                  />
                </div>
                {(
                  [
                    ["instagram", "Instagram URL"],
                    ["facebook", "Facebook URL"],
                    ["x", "X / Twitter URL"],
                    ["tiktok", "TikTok URL"],
                    ["whatsapp", "WhatsApp phone number"],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key}>
                    <label className={labelClass}>{label}</label>
                    <input
                      disabled={!canEdit}
                      value={doc.socialLinks[key]}
                      onChange={(e) =>
                        setDoc((p) => ({
                          ...p,
                          socialLinks: { ...p.socialLinks, [key]: e.target.value },
                        }))
                      }
                      placeholder={key === "whatsapp" ? "+2348000000000" : "https://..."}
                      className={inputClass}
                    />
                  </div>
                ))}
              </div>
            ) : null}

            {activeTab === "policies" ? (
              <div className="space-y-4">
                <div>
                  <label className={labelClass}>Privacy Policy</label>
                  <textarea
                    rows={5}
                    disabled={!canEdit}
                    value={doc.policies.privacy}
                    onChange={(e) =>
                      setDoc((p) => ({ ...p, policies: { ...p.policies, privacy: e.target.value } }))
                    }
                    placeholder="Explain how your business collects and protects customer data."
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Terms of Service</label>
                  <textarea
                    rows={5}
                    disabled={!canEdit}
                    value={doc.policies.terms}
                    onChange={(e) =>
                      setDoc((p) => ({ ...p, policies: { ...p.policies, terms: e.target.value } }))
                    }
                    placeholder="Terms governing purchases and storefront use."
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Shipping &amp; Returns Policy</label>
                  <textarea
                    rows={5}
                    disabled={!canEdit}
                    value={doc.policies.shippingReturns}
                    onChange={(e) =>
                      setDoc((p) => ({
                        ...p,
                        policies: { ...p.policies, shippingReturns: e.target.value },
                      }))
                    }
                    placeholder="Delivery timelines, pickup options, and return rules."
                    className={inputClass}
                  />
                </div>
              </div>
            ) : null}

            {activeTab === "seo" ? (
              <div className="space-y-4">
                <div>
                  <label className={labelClass}>SEO title</label>
                  <input
                    disabled={!canEdit}
                    maxLength={120}
                    value={seoTitle}
                    onChange={(e) => setSeoTitle(e.target.value)}
                    placeholder={storeName}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>SEO meta description</label>
                  <textarea
                    rows={3}
                    disabled={!canEdit}
                    maxLength={320}
                    value={seoDescription}
                    onChange={(e) => setSeoDescription(e.target.value)}
                    placeholder="Shown on Google results and social link previews."
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Store favicon</label>
                  <label className="mt-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
                    <Upload className="h-3.5 w-3.5" />
                    {faviconPath ? "Replace favicon" : "Upload favicon (PNG/WebP)"}
                    <input
                      type="file"
                      className="hidden"
                      disabled={!canEdit || isPending}
                      accept="image/png,image/webp,image/jpeg"
                      onChange={(e) => handleAssetUpload("favicon", e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>
              </div>
            ) : null}
          </div>
        </aside>

        {/* Right Live Visual Preview */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 xl:col-span-8">
          <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2.5">
            <span className="text-xs font-medium text-slate-600">
              Live preview — updates as you edit
            </span>
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setPreviewViewport("desktop")}
                className={`rounded p-1.5 ${
                  previewViewport === "desktop" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
                }`}
                title="Desktop preview"
              >
                <Monitor className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPreviewViewport("mobile")}
                className={`rounded p-1.5 ${
                  previewViewport === "mobile" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
                }`}
                title="Mobile preview"
              >
                <Smartphone className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex justify-center overflow-auto p-4">
            <div
              className={`max-h-[700px] w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-sm transition-all ${
                previewViewport === "mobile" ? "max-w-[390px]" : "max-w-full"
              }`}
            >
              <ThemeRenderer
                basePath={`/sites/${subdomain}`}
                storeName={storeName}
                businessName={businessName}
                logoPath={logoPath}
                supportEmail={supportEmail}
                contactPhone={contactPhone}
                address={address}
                themeKey={themeKey}
                doc={doc}
                categories={previewCategories}
                products={previewProducts}
                isBuilderPreview
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
