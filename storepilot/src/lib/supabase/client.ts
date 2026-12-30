import { createBrowserClient } from "@supabase/ssr";
import { getPublicEnv } from "@/config/env";

/**
 * Browser-side Supabase client.
 * Uses ONLY the public anon key; all reads/writes are strictly gated by RLS.
 */
export function createSupabaseBrowserClient() {
  const env = getPublicEnv();
  return createBrowserClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}
