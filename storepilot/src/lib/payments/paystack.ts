import "server-only";
import crypto from "node:crypto";
import type { CurrencyCode } from "@/lib/money";
import type {
  InitializePaymentInput,
  InitializePaymentResult,
  PaymentProvider,
  VerifiedPaymentResult,
} from "@/lib/payments/interfaces";

const PAYSTACK_BASE_URL = "https://api.paystack.co";

export interface PaystackRefundInput {
  reference: string;
  amountMinor?: bigint;
  currency?: CurrencyCode;
  merchantNote?: string;
}

export interface PaystackRefundResult {
  refundReference: string;
  status: "pending" | "processed" | "failed";
  amountMinor: bigint;
  currency: CurrencyCode;
}

export interface PaystackProviderConfig {
  secretKey: string;
  subaccountCode?: string | null;
  transactionChargeMinor?: bigint;
  feeBearer?: "account" | "subaccount";
  fetchImpl?: typeof fetch;
}

export function verifyPaystackSignature(
  rawBody: string,
  signatureHeader: string | null,
  secretKey: string,
): boolean {
  if (!signatureHeader || !secretKey) return false;
  const expected = crypto
    .createHmac("sha512", secretKey)
    .update(rawBody, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(signatureHeader.trim().toLowerCase(), "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function mapPaystackStatus(rawStatus: string | undefined): VerifiedPaymentResult["status"] {
  switch ((rawStatus ?? "").toLowerCase()) {
    case "success":
      return "succeeded";
    case "reversed":
      return "reversed";
    case "failed":
    case "abandoned":
      return "failed";
    default:
      return "pending";
  }
}

export class PaystackProvider implements PaymentProvider {
  readonly providerKey = "paystack" as const;
  private readonly secretKey: string;
  private readonly subaccountCode?: string | null;
  private readonly transactionChargeMinor?: bigint;
  private readonly feeBearer: "account" | "subaccount";
  private readonly fetchFn: typeof fetch;

  constructor(config: PaystackProviderConfig) {
    if (!config.secretKey || config.secretKey.trim().length < 10) {
      throw new Error("Paystack secret key is missing or invalid.");
    }
    this.secretKey = config.secretKey.trim();
    this.subaccountCode = config.subaccountCode;
    this.transactionChargeMinor = config.transactionChargeMinor;
    this.feeBearer = config.feeBearer ?? "subaccount";
    this.fetchFn = config.fetchImpl ?? fetch;
  }

  async initializeCharge(input: InitializePaymentInput): Promise<InitializePaymentResult> {
    if (input.amountMinor <= 0n) {
      throw new Error("Payment amount must be greater than zero.");
    }

    const body: Record<string, unknown> = {
      email: input.customerEmail,
      amount: input.amountMinor.toString(),
      currency: input.currency,
      reference: input.reference,
      callback_url: input.callbackUrl,
      metadata: input.metadata ?? {},
    };

    const subaccount = input.subaccountCode ?? this.subaccountCode;
    if (subaccount) {
      body.subaccount = subaccount;
      body.bearer = this.feeBearer;
      if (this.transactionChargeMinor && this.transactionChargeMinor > 0n) {
        body.transaction_charge = Number(this.transactionChargeMinor);
      }
    }

    const res = await this.fetchFn(`${PAYSTACK_BASE_URL}/transaction/initialize`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    const json = (await res.json().catch(() => null)) as {
      status?: boolean;
      message?: string;
      data?: { authorization_url?: string; access_code?: string; reference?: string };
    } | null;

    if (!res.ok || !json?.status || !json.data?.authorization_url || !json.data.access_code) {
      throw new Error("Could not initialize Paystack checkout session.");
    }

    return {
      authorizationUrl: json.data.authorization_url,
      accessCode: json.data.access_code,
      reference: json.data.reference ?? input.reference,
    };
  }

  async verifyTransaction(reference: string): Promise<VerifiedPaymentResult> {
    const cleanRef = reference.trim();
    if (!cleanRef) throw new Error("Missing Paystack payment reference.");

    const res = await this.fetchFn(
      `${PAYSTACK_BASE_URL}/transaction/verify/${encodeURIComponent(cleanRef)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${this.secretKey}`,
        },
        cache: "no-store",
      },
    );

    const json = (await res.json().catch(() => null)) as {
      status?: boolean;
      data?: {
        id?: number | string;
        reference?: string;
        status?: string;
        amount?: number;
        fees?: number | null;
        currency?: string;
        channel?: string | null;
        paid_at?: string | null;
      };
    } | null;

    if (!res.ok || !json?.status || !json.data) {
      throw new Error("Could not verify Paystack transaction.");
    }

    return {
      reference: json.data.reference ?? cleanRef,
      providerTransactionId: String(json.data.id ?? ""),
      status: mapPaystackStatus(json.data.status),
      amountMinor: BigInt(Math.round(Number(json.data.amount ?? 0))),
      feesMinor:
        json.data.fees !== null && json.data.fees !== undefined
          ? BigInt(Math.round(Number(json.data.fees)))
          : null,
      currency: (json.data.currency ?? "NGN").toUpperCase() as CurrencyCode,
      channel: json.data.channel ?? null,
      paidAt: json.data.paid_at ?? null,
    };
  }

  async createRefund(input: PaystackRefundInput): Promise<PaystackRefundResult> {
    const payload: Record<string, unknown> = {
      transaction: input.reference,
    };
    if (input.amountMinor !== undefined && input.amountMinor > 0n) {
      payload.amount = Number(input.amountMinor);
    }
    if (input.currency) payload.currency = input.currency;
    if (input.merchantNote) payload.merchant_note = input.merchantNote;

    const res = await this.fetchFn(`${PAYSTACK_BASE_URL}/refund`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    });

    const json = (await res.json().catch(() => null)) as {
      status?: boolean;
      data?: { id?: number | string; status?: string; amount?: number; currency?: string };
    } | null;

    if (!res.ok || !json?.status || !json.data) {
      throw new Error("Paystack refund request failed.");
    }

    const rawStatus = (json.data.status ?? "pending").toLowerCase();
    return {
      refundReference: String(json.data.id ?? `rfnd_${crypto.randomUUID()}`),
      status:
        rawStatus === "processed"
          ? "processed"
          : rawStatus === "failed"
            ? "failed"
            : "pending",
      amountMinor: BigInt(Math.round(Number(json.data.amount ?? 0))),
      currency: (json.data.currency ?? input.currency ?? "NGN").toUpperCase() as CurrencyCode,
    };
  }

  verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
    return verifyPaystackSignature(rawBody, signatureHeader, this.secretKey);
  }
}
