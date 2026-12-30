"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/config/env";
import { writeActiveTenantCookie } from "@/lib/security/active-tenant";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  ALLOWED_LOGO_TYPES,
  MAX_LOGO_BYTES,
  businessSettingsSchema,
  onboardingSchema,
  storeSettingsSchema,
  switchTenantSchema,
} from "@/modules/tenants/schemas";
import type { ActionResult } from "@/types/auth";
import type { TenantRole } from "@/types/database";

const LOGO_EXTENSION_MAP: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

async function verifyTenantRole(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  tenantId: string,
  userId: string,
  allowedRoles: readonly TenantRole[],
): Promise<TenantRole | null> {
  const { data, error } = await supabase
    .from("tenant_memberships")
    .select("role")
    .eq("tenant_id", tenantId)
    .eq("user_id", userId)
    .eq("status", "active")
    .maybeSingle();

  if (error || !data) return null;
  const role = data.role as TenantRole;
  return allowedRoles.includes(role) ? role : null;
}

export async function createStoreAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      message: "Supabase is not configured yet. Update .env.local before creating a store.",
    };
  }

  const parsed = onboardingSchema.safeParse({
    businessName: formData.get("businessName"),
    storeName: formData.get("storeName"),
    subdomain: formData.get("subdomain"),
    description: formData.get("description") ?? "",
    category: formData.get("category") ?? "",
    supportEmail: formData.get("supportEmail") ?? "",
    contactPhone: formData.get("contactPhone") ?? "",
    addressLine1: formData.get("addressLine1") ?? "",
    city: formData.get("city") ?? "",
    state: formData.get("state") ?? "",
    postalCode: formData.get("postalCode") ?? "",
    countryCode: formData.get("countryCode") ?? "NG",
    currency: formData.get("currency") ?? "NGN",
    timezone: formData.get("timezone") ?? "Africa/Lagos",
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Please sign in before creating your store." };
  }

  const rl = await checkRateLimit("tenant.create", user.id, 5, 60 * 60 * 1000);
  if (!rl.allowed) {
    return {
      ok: false,
      message: "Too many store creation attempts. Please wait a while before trying again.",
    };
  }

  const addressJson = {
    ...(parsed.data.addressLine1 ? { line1: parsed.data.addressLine1 } : {}),
    ...(parsed.data.city ? { city: parsed.data.city } : {}),
    ...(parsed.data.state ? { state: parsed.data.state } : {}),
    ...(parsed.data.postalCode ? { postal_code: parsed.data.postalCode } : {}),
    country: parsed.data.countryCode,
  };

  // Canonical root domain is resolved strictly inside PostgreSQL platform_settings (F2).
  const { data, error } = await supabase.rpc("create_tenant_with_store", {
    p_business_name: parsed.data.businessName,
    p_store_name: parsed.data.storeName,
    p_subdomain: parsed.data.subdomain,
    p_country_code: parsed.data.countryCode,
    p_currency: parsed.data.currency,
    p_description: parsed.data.description,
    p_category: parsed.data.category,
    p_support_email: parsed.data.supportEmail,
    p_contact_phone: parsed.data.contactPhone,
    p_address_json: addressJson,
    p_timezone: parsed.data.timezone,
  });

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        message: "That store address is already taken. Try a different subdomain.",
        fieldErrors: {
          subdomain: ["That store address is already taken."],
        },
      };
    }
    if (error.code === "42501") {
      return {
        ok: false,
        message: "Verify your email address before creating a store.",
      };
    }
    if (error.code === "22023") {
      return {
        ok: false,
        message:
          "Please check your store details. The subdomain may be reserved or your account may have reached its store limit.",
      };
    }
    return {
      ok: false,
      message: "Could not create your store right now. Please try again.",
    };
  }

  const created = Array.isArray(data) ? data[0] : data;
  if (created?.tenant_id) {
    await writeActiveTenantCookie(String(created.tenant_id));
  }

  revalidatePath("/dashboard", "layout");
  redirect("/dashboard");
}

export async function switchTenantAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, message: "Supabase is not configured yet." };
  }

  const parsed = switchTenantSchema.safeParse({
    tenantId: formData.get("tenantId"),
  });

  if (!parsed.success) {
    return { ok: false, message: "Invalid business workspace." };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Please sign in first." };
  }

  const role = await verifyTenantRole(supabase, parsed.data.tenantId, user.id, [
    "owner",
    "admin",
    "manager",
    "staff",
  ]);

  if (!role) {
    return { ok: false, message: "You do not have active access to that business." };
  }

  await writeActiveTenantCookie(parsed.data.tenantId);
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Workspace switched." };
}

export async function updateBusinessSettingsAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, message: "Supabase is not configured yet." };
  }

  const parsed = businessSettingsSchema.safeParse({
    tenantId: formData.get("tenantId"),
    businessName: formData.get("businessName"),
    description: formData.get("description") ?? "",
    category: formData.get("category") ?? "",
    supportEmail: formData.get("supportEmail") ?? "",
    contactPhone: formData.get("contactPhone") ?? "",
    addressLine1: formData.get("addressLine1") ?? "",
    addressLine2: formData.get("addressLine2") ?? "",
    city: formData.get("city") ?? "",
    state: formData.get("state") ?? "",
    postalCode: formData.get("postalCode") ?? "",
    countryCode: formData.get("countryCode") ?? "NG",
    currency: formData.get("currency") ?? "NGN",
    timezone: formData.get("timezone") ?? "Africa/Lagos",
    orderPrefix: formData.get("orderPrefix") ?? "SP",
    lowStockThreshold: formData.get("lowStockThreshold") ?? 5,
    taxInclusivePricing: formData.get("taxInclusivePricing") === "on",
    customerNotesEnabled: formData.get("customerNotesEnabled") === "on",
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Please sign in first." };
  }

  const role = await verifyTenantRole(supabase, parsed.data.tenantId, user.id, [
    "owner",
    "admin",
  ]);
  if (!role) {
    return {
      ok: false,
      message: "Only business owners and admins can update business settings.",
    };
  }

  const addressJson = {
    ...(parsed.data.addressLine1 ? { line1: parsed.data.addressLine1 } : {}),
    ...(parsed.data.addressLine2 ? { line2: parsed.data.addressLine2 } : {}),
    ...(parsed.data.city ? { city: parsed.data.city } : {}),
    ...(parsed.data.state ? { state: parsed.data.state } : {}),
    ...(parsed.data.postalCode ? { postal_code: parsed.data.postalCode } : {}),
    country: parsed.data.countryCode,
  };

  const preferencesJson = {
    order_prefix: parsed.data.orderPrefix || "SP",
    low_stock_threshold: parsed.data.lowStockThreshold,
    tax_inclusive_pricing: parsed.data.taxInclusivePricing,
    customer_notes_enabled: parsed.data.customerNotesEnabled,
  };

  const { data: updated, error } = await supabase
    .from("tenants")
    .update({
      business_name: parsed.data.businessName,
      description: parsed.data.description,
      category: parsed.data.category,
      support_email: parsed.data.supportEmail,
      contact_phone: parsed.data.contactPhone,
      address_json: addressJson,
      country_code: parsed.data.countryCode,
      base_currency: parsed.data.currency,
      timezone: parsed.data.timezone,
      preferences_json: preferencesJson,
    })
    .eq("id", parsed.data.tenantId)
    .select("id")
    .single();

  if (error || !updated) {
    return {
      ok: false,
      message: "Could not save business settings right now. Please try again.",
    };
  }

  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: parsed.data.tenantId,
    p_action: "tenant.settings_updated",
    p_resource_type: "tenant",
    p_resource_id: parsed.data.tenantId,
    p_after_json: {
      business_name: parsed.data.businessName,
      category: parsed.data.category,
      country_code: parsed.data.countryCode,
      base_currency: parsed.data.currency,
      timezone: parsed.data.timezone,
    },
  });

  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Business settings saved." };
}

export async function updateStoreSettingsAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, message: "Supabase is not configured yet." };
  }

  const parsed = storeSettingsSchema.safeParse({
    tenantId: formData.get("tenantId"),
    storeId: formData.get("storeId"),
    storeName: formData.get("storeName"),
    isLive: formData.get("isLive") === "on",
    contactEmail: formData.get("contactEmail") ?? "",
    contactPhone: formData.get("contactPhone") ?? "",
    timezone: formData.get("timezone") ?? "Africa/Lagos",
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Please sign in first." };
  }

  const role = await verifyTenantRole(supabase, parsed.data.tenantId, user.id, [
    "owner",
    "admin",
  ]);
  if (!role) {
    return {
      ok: false,
      message: "Only business owners and admins can update store settings.",
    };
  }

  const { data: updated, error } = await supabase
    .from("stores")
    .update({
      name: parsed.data.storeName,
      is_live: parsed.data.isLive,
      contact_email: parsed.data.contactEmail,
      contact_phone: parsed.data.contactPhone,
      timezone: parsed.data.timezone,
    })
    .eq("id", parsed.data.storeId)
    .eq("tenant_id", parsed.data.tenantId)
    .select("id")
    .single();

  if (error || !updated) {
    return {
      ok: false,
      message: "Could not save store settings right now. Please try again.",
    };
  }

  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: parsed.data.tenantId,
    p_action: "store.settings_updated",
    p_resource_type: "store",
    p_resource_id: parsed.data.storeId,
    p_after_json: {
      name: parsed.data.storeName,
      is_live: parsed.data.isLive,
      timezone: parsed.data.timezone,
    },
  });

  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Store settings updated." };
}

export async function uploadBusinessLogoAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, message: "Supabase is not configured yet." };
  }

  const tenantId = String(formData.get("tenantId") ?? "");
  const file = formData.get("logo");

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tenantId)) {
    return { ok: false, message: "Invalid business workspace." };
  }

  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Choose a PNG, JPG, WebP, or AVIF image to upload." };
  }

  if (!ALLOWED_LOGO_TYPES.has(file.type)) {
    return {
      ok: false,
      message: "Only JPEG, PNG, WebP, and AVIF images are allowed (SVG is blocked for security).",
    };
  }

  if (file.size > MAX_LOGO_BYTES) {
    return { ok: false, message: "Logo file must be 5 MB or smaller." };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Please sign in first." };
  }

  const role = await verifyTenantRole(supabase, tenantId, user.id, ["owner", "admin"]);
  if (!role) {
    return { ok: false, message: "Only business owners and admins can upload a logo." };
  }

  const rl = await checkRateLimit("tenant.logo_upload", user.id, 15, 60 * 60 * 1000);
  if (!rl.allowed) {
    return { ok: false, message: "Too many logo uploads. Please wait before trying again." };
  }

  const { data: currentTenant } = await supabase
    .from("tenants")
    .select("logo_path")
    .eq("id", tenantId)
    .maybeSingle();

  const ext = LOGO_EXTENSION_MAP[file.type] ?? "png";
  const objectPath = `${tenantId}/branding/${crypto.randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadError } = await supabase.storage
    .from("store-public")
    .upload(objectPath, buffer, {
      contentType: file.type,
      cacheControl: "3600",
      upsert: false,
    });

  if (uploadError) {
    return {
      ok: false,
      message: "Logo upload failed. Confirm storage bucket policies are deployed.",
    };
  }

  const { error: updateError } = await supabase
    .from("tenants")
    .update({ logo_path: objectPath })
    .eq("id", tenantId);

  if (updateError) {
    await supabase.storage.from("store-public").remove([objectPath]);
    return { ok: false, message: "Could not save the new logo to your business profile." };
  }

  if (currentTenant?.logo_path && currentTenant.logo_path !== objectPath) {
    await supabase.storage.from("store-public").remove([currentTenant.logo_path]);
  }

  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: tenantId,
    p_action: "tenant.logo_updated",
    p_resource_type: "tenant",
    p_resource_id: tenantId,
    p_after_json: { logo_path: objectPath },
  });

  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Business logo uploaded." };
}

export async function removeBusinessLogoAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, message: "Supabase is not configured yet." };
  }

  const tenantId = String(formData.get("tenantId") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tenantId)) {
    return { ok: false, message: "Invalid business workspace." };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Please sign in first." };
  }

  const role = await verifyTenantRole(supabase, tenantId, user.id, ["owner", "admin"]);
  if (!role) {
    return { ok: false, message: "Only business owners and admins can remove the logo." };
  }

  const { data: tenant } = await supabase
    .from("tenants")
    .select("logo_path")
    .eq("id", tenantId)
    .maybeSingle();

  const oldPath = tenant?.logo_path ?? null;

  const { error } = await supabase
    .from("tenants")
    .update({ logo_path: null })
    .eq("id", tenantId);

  if (error) {
    return { ok: false, message: "Could not remove the business logo right now." };
  }

  if (oldPath) {
    await supabase.storage.from("store-public").remove([oldPath]);
  }

  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: tenantId,
    p_action: "tenant.logo_removed",
    p_resource_type: "tenant",
    p_resource_id: tenantId,
    p_after_json: {},
  });

  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Business logo removed." };
}

export async function markNotificationReadAction(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const notificationId = String(formData.get("notificationId") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(notificationId)) {
    return;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("recipient_user_id", user.id);

  revalidatePath("/dashboard", "layout");
}

export async function markAllNotificationsReadAction(): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_user_id", user.id)
    .is("read_at", null);

  revalidatePath("/dashboard", "layout");
}
