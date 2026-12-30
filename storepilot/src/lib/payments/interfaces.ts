/**
 * Provider-independent payment interfaces.
 * MVP uses merchant-owned Paystack accounts for storefront orders, strictly
 * separated from StorePilot's own Paystack platform billing account.
 * All monetary amounts use BigInt minor units + ISO 4217 currency code.
 */

import type { CurrencyCode } from "@/lib/money";

export interface InitializePaymentInput {
  reference: string;
  amountMinor: bigint;
  currency: CurrencyCode;
  customerEmail: string;
  callbackUrl: string;
  metadata?: Record<string, string>;
  subaccountCode?: string;
}

export interface InitializePaymentResult {
  authorizationUrl: string;
  accessCode: string;
  reference: string;
}

export interface VerifiedPaymentResult {
  reference: string;
  providerTransactionId: string;
  status: "succeeded" | "failed" | "pending" | "reversed";
  amountMinor: bigint;
  feesMinor: bigint | null;
  currency: CurrencyCode;
  channel: string | null;
  paidAt: string | null;
}

export interface PaymentProvider {
  readonly providerKey: "paystack" | "stripe" | "flutterwave";
  initializeCharge(input: InitializePaymentInput): Promise<InitializePaymentResult>;
  verifyTransaction(reference: string): Promise<VerifiedPaymentResult>;
  verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean;
}
