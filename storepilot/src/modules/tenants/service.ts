import "server-only";
import { isSupabaseConfigured } from "@/config/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  AuditLogEntry,
  NotificationItem,
  PublicStorefrontContext,
  SubscriptionSummary,
} from "@/types/database";

/**
 * Fetches minimal public storefront metadata via the SECURITY DEFINER RPC.
 * Never exposes private tenant, customer, or billing fields.
 */
export async function getPublicStorefrontContext(
  tenantKey: string,
): Promise<PublicStorefrontContext | null> {
  if (!isSupabaseConfigured()) return null;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_public_storefront_context", {
    p_key: tenantKey.trim().toLowerCase(),
  });

  if (error || !Array.isArray(data) || data.length === 0) {
    return null;
  }

  return data[0] as PublicStorefrontContext;
}

export async function getTenantSubscription(
  tenantId: string,
): Promise<{ data: SubscriptionSummary | null; error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { data: null, error: null };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("subscriptions")
    .select(
      `
      id,
      billing_interval,
      status,
      current_period_start,
      current_period_end,
      cancel_at_period_end,
      subscription_plans (
        code,
        name,
        monthly_price_minor,
        annual_price_minor,
        currency,
        limits_json
      )
    `,
    )
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (error) {
    return { data: null, error: "Subscription details could not be loaded for your role." };
  }

  if (!data) {
    return { data: null, error: null };
  }

  const plan = (data as unknown as {
    subscription_plans: {
      code: string;
      name: string;
      monthly_price_minor: string | number;
      annual_price_minor: string | number;
      currency: string;
      limits_json: Record<string, unknown> | null;
    } | null;
  }).subscription_plans;

  if (!plan) {
    return { data: null, error: null };
  }

  return {
    data: {
      id: data.id,
      billing_interval: data.billing_interval as "monthly" | "annual",
      status: data.status,
      current_period_start: data.current_period_start,
      current_period_end: data.current_period_end,
      cancel_at_period_end: Boolean(data.cancel_at_period_end),
      plan_code: plan.code,
      plan_name: plan.name,
      monthly_price_minor: String(plan.monthly_price_minor),
      annual_price_minor: String(plan.annual_price_minor),
      currency: plan.currency,
      limits_json: plan.limits_json ?? {},
    },
    error: null,
  };
}

export async function getTenantRecentAuditLogs(
  tenantId: string,
  limit = 10,
): Promise<{ data: AuditLogEntry[]; error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { data: [], error: null };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("audit_logs")
    .select(
      "id, tenant_id, actor_type, actor_id, action, resource_type, resource_id, after_json, created_at",
    )
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    return { data: [], error: "Activity logs could not be loaded." };
  }

  return { data: (data ?? []) as AuditLogEntry[], error: null };
}

export async function getTenantMemberCount(tenantId: string): Promise<number> {
  if (!isSupabaseConfigured()) return 0;

  const supabase = await createSupabaseServerClient();
  const { count } = await supabase
    .from("tenant_memberships")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenantId)
    .eq("status", "active");

  return count ?? 0;
}

export async function getUserNotifications(
  limit = 30,
): Promise<{ data: NotificationItem[]; error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { data: [], error: null };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("notifications")
    .select("id, tenant_id, event_type, title, body, action_url, read_at, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    return { data: [], error: "Could not load notifications right now." };
  }

  return { data: (data ?? []) as NotificationItem[], error: null };
}
