import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getPublicEnv, getServerServiceRoleKey } from "@/config/env";

/**
 * Privileged server-only Supabase admin client.
 * BYPASSES Row Level Security — use strictly for verified webhooks, scheduled jobs,
 * and pre-auth internal operations. Never import in Client Components.
 */
export function createSupabaseAdminClient() {
  const env = getPublicEnv();
  const serviceRoleKey = getServerServiceRoleKey();

  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
