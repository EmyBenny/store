import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getPublicEnv } from "@/config/env";

/**
 * Server-side Supabase client scoped to the signed-in user's session cookies.
 * Always keeps Row Level Security active.
 * Host-only cookies (no Domain attribute) prevent cookie leakage across subdomains.
 */
export async function createSupabaseServerClient() {
  const env = getPublicEnv();
  const cookieStore = await cookies();

  return createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, {
                ...options,
                httpOnly: true,
                sameSite: "lax",
                secure: process.env.NODE_ENV === "production",
                path: "/",
              });
            });
          } catch {
            // setAll may be called from a Server Component where cookie mutation is disallowed.
            // Session refresh is handled cleanly by middleware.ts.
          }
        },
      },
    },
  );
}
