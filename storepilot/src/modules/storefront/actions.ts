"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { isSupabaseConfigured } from "@/config/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ALLOWED_LOGO_TYPES, MAX_LOGO_BYTES } from "@/modules/tenants/schemas";
import { storefrontDraftSchema } from "@/modules/storefront/schemas";
import { hashPreviewToken } from "@/modules/storefront/service";
import type { ActionResult } from "@/types/auth";
import type { TenantRole } from "@/types/database";
import type { StorefrontDocument } from "@/types/storefront";

const IMAGE_EXT_MAP: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

async function requireRole(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  tenantId: string,
  allowed: readonly TenantRole[],
): Promise<{ userId: string; role: TenantRole } | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("tenant_memberships")
    .select("role")
    .eq("tenant_id", tenantId)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();
  if (!data) return null;
  const role = data.role as TenantRole;
  return allowed.includes(role) ? { userId: user.id, role } : null;
}

export async function saveStorefrontDraftAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, message: "Supabase is not configured yet." };
  }

  const parsed = storefrontDraftSchema.safeParse({
    tenantId: formData.get("tenantId"),
    storeId: formData.get("storeId"),
    themeKey: formData.get("themeKey"),
    seoTitle: formData.get("seoTitle") ?? "",
    seoDescription: formData.get("seoDescription") ?? "",
    primaryColor: formData.get("primaryColor"),
    secondaryColor: formData.get("secondaryColor"),
    backgroundColor: formData.get("backgroundColor"),
    font: formData.get("font"),
    showHero: formData.get("showHero") === "on",
    showPromoBanner: formData.get("showPromoBanner") === "on",
    showCategories: formData.get("showCategories") === "on",
    showFeaturedProducts: formData.get("showFeaturedProducts") === "on",
    showAbout: formData.get("showAbout") === "on",
    heroEyebrow: formData.get("heroEyebrow") ?? "",
    heroHeading: formData.get("heroHeading") ?? "",
    heroSubheading: formData.get("heroSubheading") ?? "",
    heroCtaLabel: formData.get("heroCtaLabel") ?? "",
    heroCtaHref: formData.get("heroCtaHref") ?? "/shop",
    promoText: formData.get("promoText") ?? "",
    promoSubtext: formData.get("promoSubtext") ?? "",
    aboutHeading: formData.get("aboutHeading") ?? "",
    aboutBody: formData.get("aboutBody") ?? "",
    instagram: formData.get("instagram") ?? "",
    facebook: formData.get("facebook") ?? "",
    x: formData.get("x") ?? "",
    tiktok: formData.get("tiktok") ?? "",
    whatsapp: formData.get("whatsapp") ?? "",
    footerTagline: formData.get("footerTagline") ?? "",
    footerCopyright: formData.get("footerCopyright") ?? "",
    policyPrivacy: formData.get("policyPrivacy") ?? "",
    policyTerms: formData.get("policyTerms") ?? "",
    policyShippingReturns: formData.get("policyShippingReturns") ?? "",
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Please fix the highlighted fields before saving.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createSupabaseServerClient();
  const actor = await requireRole(supabase, parsed.data.tenantId, ["owner", "admin", "manager"]);
  if (!actor) {
    return { ok: false, message: "You do not have permission to edit this storefront." };
  }

  const { data: existing } = await supabase
    .from("storefront_configs")
    .select("draft_config")
    .eq("store_id", parsed.data.storeId)
    .eq("tenant_id", parsed.data.tenantId)
    .maybeSingle();

  const existingHeroImage =
    (existing?.draft_config as Partial<StorefrontDocument> | null)?.hero?.imagePath ?? null;

  const draftDoc: StorefrontDocument = {
    colors: {
      primary: parsed.data.primaryColor,
      secondary: parsed.data.secondaryColor,
      background: parsed.data.backgroundColor,
    },
    font: parsed.data.font as StorefrontDocument["font"],
    sections: {
      showHero: parsed.data.showHero,
      showPromoBanner: parsed.data.showPromoBanner,
      showCategories: parsed.data.showCategories,
      showFeaturedProducts: parsed.data.showFeaturedProducts,
      showAbout: parsed.data.showAbout,
    },
    hero: {
      eyebrow: parsed.data.heroEyebrow,
      heading: parsed.data.heroHeading,
      subheading: parsed.data.heroSubheading,
      ctaLabel: parsed.data.heroCtaLabel,
      ctaHref: parsed.data.heroCtaHref || "/shop",
      imagePath: existingHeroImage,
    },
    promoBanner: {
      text: parsed.data.promoText,
      subtext: parsed.data.promoSubtext,
    },
    about: {
      heading: parsed.data.aboutHeading,
      body: parsed.data.aboutBody,
    },
    socialLinks: {
      instagram: parsed.data.instagram,
      facebook: parsed.data.facebook,
      x: parsed.data.x,
      tiktok: parsed.data.tiktok,
      whatsapp: parsed.data.whatsapp,
    },
    footer: {
      tagline: parsed.data.footerTagline,
      copyright: parsed.data.footerCopyright,
    },
    policies: {
      privacy: parsed.data.policyPrivacy,
      terms: parsed.data.policyTerms,
      shippingReturns: parsed.data.policyShippingReturns,
    },
  };

  const { error } = existing
    ? await supabase
        .from("storefront_configs")
        .update({
          theme_key: parsed.data.themeKey,
          draft_config: draftDoc,
          seo_title: parsed.data.seoTitle || null,
          seo_description: parsed.data.seoDescription || null,
        })
        .eq("store_id", parsed.data.storeId)
        .eq("tenant_id", parsed.data.tenantId)
    : await supabase.from("storefront_configs").insert({
        tenant_id: parsed.data.tenantId,
        store_id: parsed.data.storeId,
        theme_key: parsed.data.themeKey,
        draft_config: draftDoc,
        publication_status: "draft",
        seo_title: parsed.data.seoTitle || null,
        seo_description: parsed.data.seoDescription || null,
      });

  if (error) {
    return { ok: false, message: "Could not save storefront draft right now." };
  }

  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: parsed.data.tenantId,
    p_action: "storefront.draft_updated",
    p_resource_type: "storefront_config",
    p_resource_id: parsed.data.storeId,
    p_after_json: { theme_key: parsed.data.themeKey },
  });

  revalidatePath("/dashboard/storefront");
  return { ok: true, message: "Draft saved. Publish when you are ready for shoppers to see changes." };
}

export async function publishStorefrontAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const storeId = String(formData.get("storeId") ?? "");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("publish_storefront", { p_store_id: storeId });

  if (error) {
    if (error.code === "42501") {
      return { ok: false, message: "Only business owners and admins can publish the storefront." };
    }
    return { ok: false, message: "Could not publish storefront right now." };
  }

  revalidatePath("/dashboard", "layout");
  revalidatePath("/sites", "layout");
  return { ok: true, message: "Storefront published live." };
}

export async function unpublishStorefrontAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const storeId = String(formData.get("storeId") ?? "");
  const target = formData.get("targetStatus") === "draft" ? "draft" : "paused";
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("unpublish_storefront", {
    p_store_id: storeId,
    p_target_status: target,
  });

  if (error) {
    if (error.code === "42501") {
      return { ok: false, message: "Only business owners and admins can unpublish the storefront." };
    }
    return { ok: false, message: "Could not update storefront status." };
  }

  revalidatePath("/dashboard", "layout");
  revalidatePath("/sites", "layout");
  return {
    ok: true,
    message: target === "draft" ? "Storefront moved back to draft." : "Storefront paused.",
  };
}

export async function createPreviewLinkAction(
  formData: FormData,
): Promise<ActionResult<{ previewPath: string; expiresAt: string }>> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };
  const storeId = String(formData.get("storeId") ?? "");
  const subdomain = String(formData.get("subdomain") ?? "").trim().toLowerCase();
  if (!storeId || !subdomain) return { ok: false, message: "Missing store details." };

  const rawToken = crypto.randomBytes(32).toString("base64url");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("rotate_storefront_preview_token", {
    p_store_id: storeId,
    p_token_hash: hashPreviewToken(rawToken),
    p_expires_in_hours: 24,
  });

  if (error) {
    return { ok: false, message: "Could not generate a preview link." };
  }

  return {
    ok: true,
    message: "Private preview link created (expires in 24 hours; not indexed by search engines).",
    data: {
      previewPath: `/sites/${encodeURIComponent(subdomain)}?preview=${encodeURIComponent(rawToken)}`,
      expiresAt: String(data),
    },
  };
}

export async function uploadStorefrontAssetAction(
  formData: FormData,
): Promise<ActionResult<{ path: string }>> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Supabase is not configured yet." };

  const tenantId = String(formData.get("tenantId") ?? "");
  const storeId = String(formData.get("storeId") ?? "");
  const kind = formData.get("kind") === "favicon" ? "favicon" : "hero";
  const file = formData.get("file");

  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Choose an image file to upload." };
  }
  if (!ALLOWED_LOGO_TYPES.has(file.type)) {
    return { ok: false, message: "Only JPEG, PNG, WebP, and AVIF images are allowed." };
  }
  if (file.size > MAX_LOGO_BYTES) {
    return { ok: false, message: "File must be 5 MB or smaller." };
  }

  const supabase = await createSupabaseServerClient();
  const actor = await requireRole(supabase, tenantId, ["owner", "admin", "manager"]);
  if (!actor) return { ok: false, message: "Not authorized to upload storefront media." };

  const ext = IMAGE_EXT_MAP[file.type] ?? "png";
  const objectPath = `${tenantId}/storefront/${crypto.randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadErr } = await supabase.storage
    .from("store-public")
    .upload(objectPath, buffer, { contentType: file.type, cacheControl: "3600", upsert: false });

  if (uploadErr) {
    return { ok: false, message: "Upload failed. Verify storage policies are applied." };
  }

  const { data: existing } = await supabase
    .from("storefront_configs")
    .select("draft_config, favicon_path")
    .eq("store_id", storeId)
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (kind === "favicon") {
    if (existing) {
      await supabase
        .from("storefront_configs")
        .update({ favicon_path: objectPath })
        .eq("store_id", storeId)
        .eq("tenant_id", tenantId);
    } else {
      await supabase.from("storefront_configs").insert({
        tenant_id: tenantId,
        store_id: storeId,
        favicon_path: objectPath,
        publication_status: "draft",
        draft_config: {},
      });
    }
    if (existing?.favicon_path) {
      await supabase.storage.from("store-public").remove([existing.favicon_path]);
    }
  } else {
    const currentDraft = (existing?.draft_config ?? {}) as Record<string, unknown>;
    const currentHero = (currentDraft.hero ?? {}) as Record<string, unknown>;
    const oldHeroPath = typeof currentHero.imagePath === "string" ? currentHero.imagePath : null;
    const updatedDraft = {
      ...currentDraft,
      hero: {
        ...currentHero,
        imagePath: objectPath,
      },
    };
    if (existing) {
      await supabase
        .from("storefront_configs")
        .update({ draft_config: updatedDraft })
        .eq("store_id", storeId)
        .eq("tenant_id", tenantId);
    } else {
      await supabase.from("storefront_configs").insert({
        tenant_id: tenantId,
        store_id: storeId,
        publication_status: "draft",
        draft_config: updatedDraft,
      });
    }
    if (oldHeroPath) {
      await supabase.storage.from("store-public").remove([oldHeroPath]);
    }
  }

  revalidatePath("/dashboard/storefront");
  return { ok: true, message: kind === "favicon" ? "Favicon uploaded." : "Hero image uploaded.", data: { path: objectPath } };
}
