"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getPublicEnv, isSupabaseConfigured } from "@/config/env";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { sanitizeNextPath } from "@/lib/security/redirect";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from "@/modules/auth/schemas";
import type { ActionResult } from "@/types/auth";

function ensureConfigured(): ActionResult | null {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      message:
        "Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local (or Vercel Environment Variables) and restart the server.",
    };
  }
  return null;
}

async function getClientIdentifier(suffix = ""): Promise<string> {
  const hdrs = await headers();
  const forwarded = hdrs.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = hdrs.get("x-real-ip")?.trim();
  const ip = forwarded || realIp || "unknown";
  return suffix ? `${ip}:${suffix}` : ip;
}

export async function loginAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const configError = ensureConfigured();
  if (configError) return configError;

  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") ?? undefined,
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Check your email and password and try again.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const rl = await checkRateLimit(
    "auth.login",
    await getClientIdentifier(parsed.data.email),
    10,
    15 * 60 * 1000,
  );
  if (!rl.allowed) {
    return {
      ok: false,
      message: "Too many sign-in attempts. Please wait a few minutes and try again.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return {
      ok: false,
      message: "Invalid email or password. Confirm your email address if you recently signed up.",
    };
  }

  const destination = sanitizeNextPath(parsed.data.next, "/dashboard");
  redirect(destination);
}

export async function registerAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const configError = ensureConfigured();
  if (configError) return configError;

  const parsed = registerSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const rl = await checkRateLimit("auth.register", await getClientIdentifier(), 5, 60 * 60 * 1000);
  if (!rl.allowed) {
    return {
      ok: false,
      message: "Too many registration attempts. Please try again later.",
    };
  }

  const env = getPublicEnv();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/onboarding`,
      data: {
        full_name: parsed.data.fullName,
      },
    },
  });

  if (error) {
    return {
      ok: false,
      message: "Unable to create account with those details. If you already registered, try signing in.",
    };
  }

  if (data.session) {
    redirect("/onboarding");
  }

  return {
    ok: true,
    message:
      "Account created. Check your inbox for the verification link to confirm your email and continue setting up your store.",
  };
}

export async function logoutAction(): Promise<void> {
  if (!isSupabaseConfigured()) {
    redirect("/login");
  }
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut().catch(() => {
    // Clear client view even if upstream revocation failed.
  });
  redirect("/login");
}

export async function forgotPasswordAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const configError = ensureConfigured();
  if (configError) return configError;

  const parsed = forgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Enter a valid email address.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const rl = await checkRateLimit(
    "auth.forgot",
    await getClientIdentifier(parsed.data.email),
    5,
    60 * 60 * 1000,
  );
  if (!rl.allowed) {
    return {
      ok: false,
      message: "Too many password reset requests. Please try again later.",
    };
  }

  const env = getPublicEnv();
  const supabase = await createSupabaseServerClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/reset-password`,
  });

  // Always return the same neutral message to prevent account enumeration.
  return {
    ok: true,
    message:
      "If an account exists for that email address, we have sent a password reset link.",
  };
}

export async function resetPasswordAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const configError = ensureConfigured();
  if (configError) return configError;

  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const rl = await checkRateLimit("auth.reset", await getClientIdentifier(), 10, 60 * 60 * 1000);
  if (!rl.allowed) {
    return {
      ok: false,
      message: "Too many password update attempts. Please try again later.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      message: "Your reset link has expired or is invalid. Request a new password reset email.",
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return {
      ok: false,
      message: "Unable to update your password. Request a new reset link and try again.",
    };
  }

  redirect("/dashboard");
}

export async function updateProfileAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const configError = ensureConfigured();
  if (configError) return configError;

  const parsed = updateProfileSchema.safeParse({
    fullName: formData.get("fullName"),
    phone: formData.get("phone") ?? "",
    preferredLocale: formData.get("preferredLocale") ?? "en-NG",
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
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { ok: false, message: "Please sign in again to update your profile." };
  }

  // Upsert + select().single() guarantees we never report false success on 0 updated rows (F9).
  const { data, error } = await supabase
    .from("user_profiles")
    .upsert(
      {
        id: user.id,
        full_name: parsed.data.fullName,
        phone: parsed.data.phone || null,
        preferred_locale: parsed.data.preferredLocale,
      },
      { onConflict: "id" },
    )
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, message: "Could not save profile changes. Please try again." };
  }

  revalidatePath("/dashboard/settings/profile");
  revalidatePath("/dashboard");

  return {
    ok: true,
    message: "Your profile details have been saved.",
  };
}
