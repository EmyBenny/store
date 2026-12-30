import "server-only";
import { decryptSecretValue, isEncryptionConfigured } from "@/lib/security/envelope";
import { PaystackProvider } from "@/lib/payments/paystack";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { MerchantPaymentMode } from "@/types/commerce";

export interface ResolvedMerchantPaystack {
  mode: Exclude<MerchantPaymentMode, "unconfigured">;
  provider: PaystackProvider;
  secretKeyForWebhook: string;
  publicKey: string | null;
  subaccountCode: string | null;
  platformFeeBps: number;
  isTestMode: boolean;
}

/**
 * Resolves a tenant's configured storefront Paystack provider.
 * Strictly separated from StorePilot's platform subscription billing.
 * Returns null when payment is unconfigured, disabled, or missing required credentials.
 * NEVER falls back silently to StorePilot's own account without explicit subaccount configuration.
 */
export async function resolveMerchantPaystack(
  tenantId: string,
  orderAmountMinor?: bigint,
): Promise<ResolvedMerchantPaystack | null> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("merchant_payment_settings")
    .select(
      "mode, public_key, encrypted_secret_key, subaccount_code, platform_fee_bps, fee_bearer, is_test_mode, is_enabled",
    )
    .eq("tenant_id", tenantId)
    .eq("provider", "paystack")
    .maybeSingle();

  if (error || !data || !data.is_enabled) {
    return null;
  }

  const mode = data.mode as MerchantPaymentMode;
  if (mode === "unconfigured") {
    return null;
  }

  if (mode === "merchant_paystack") {
    if (!data.encrypted_secret_key || !isEncryptionConfigured()) {
      return null;
    }
    try {
      const secretKey = decryptSecretValue(String(data.encrypted_secret_key));
      return {
        mode: "merchant_paystack",
        provider: new PaystackProvider({ secretKey }),
        secretKeyForWebhook: secretKey,
        publicKey: data.public_key ? String(data.public_key) : null,
        subaccountCode: null,
        platformFeeBps: 0,
        isTestMode: Boolean(data.is_test_mode),
      };
    } catch {
      return null;
    }
  }

  // mode === 'paystack_subaccount'
  const platformSecret = process.env.PAYSTACK_SECRET_KEY?.trim();
  const subaccountCode = data.subaccount_code ? String(data.subaccount_code).trim() : "";
  if (!platformSecret || !subaccountCode) {
    return null;
  }

  const platformFeeBps = Math.max(0, Math.min(5000, Number(data.platform_fee_bps ?? 0)));
  const transactionChargeMinor =
    orderAmountMinor && platformFeeBps > 0
      ? (orderAmountMinor * BigInt(platformFeeBps)) / 10000n
      : 0n;

  const feeBearer = data.fee_bearer === "account" ? "account" : "subaccount";

  return {
    mode: "paystack_subaccount",
    provider: new PaystackProvider({
      secretKey: platformSecret,
      subaccountCode,
      transactionChargeMinor: transactionChargeMinor > 0n ? transactionChargeMinor : undefined,
      feeBearer,
    }),
    secretKeyForWebhook: platformSecret,
    publicKey:
      data.public_key
        ? String(data.public_key)
        : process.env.PAYSTACK_PUBLIC_KEY?.trim() || null,
    subaccountCode,
    platformFeeBps,
    isTestMode: Boolean(data.is_test_mode),
  };
}
