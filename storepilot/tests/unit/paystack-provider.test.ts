import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import {
  mapPaystackStatus,
  PaystackProvider,
  verifyPaystackSignature,
} from "@/lib/payments/paystack";
import { decryptSecretValue, encryptSecretValue } from "@/lib/security/envelope";

describe("Paystack provider (mocked HTTP) & envelope encryption", () => {
  const originalMasterKey = process.env.SECRETS_ENCRYPTION_MASTER_KEY;

  beforeEach(() => {
    process.env.SECRETS_ENCRYPTION_MASTER_KEY = crypto.randomBytes(32).toString("base64");
  });

  afterEach(() => {
    process.env.SECRETS_ENCRYPTION_MASTER_KEY = originalMasterKey;
    vi.restoreAllMocks();
  });

  it("encrypts and decrypts merchant secret keys with AES-256-GCM", () => {
    const sample = "sk_test_example_placeholder_value";
    const enc = encryptSecretValue(sample);
    expect(enc.ciphertext).not.toContain(sample);
    expect(enc.ciphertext.split(".")).toHaveLength(3);
    expect(decryptSecretValue(enc.ciphertext)).toBe(sample);
  });

  it("rejects tampered ciphertext", () => {
    const enc = encryptSecretValue("sk_test_tamper_check");
    const [iv, tag, data] = enc.ciphertext.split(".");
    const flipped = `${iv}.${tag}.${data?.slice(0, -2)}AA`;
    expect(() => decryptSecretValue(flipped)).toThrow();
  });

  it("verifies valid HMAC-SHA512 webhook signatures and rejects invalid/tampered ones", () => {
    const secret = "sk_test_webhook_signing_key";
    const rawBody = JSON.stringify({ event: "charge.success", data: { reference: "sp_ref_1", amount: 50000 } });
    const sig = crypto.createHmac("sha512", secret).update(rawBody, "utf8").digest("hex");

    expect(verifyPaystackSignature(rawBody, sig, secret)).toBe(true);
    expect(verifyPaystackSignature(rawBody + " ", sig, secret)).toBe(false);
    expect(verifyPaystackSignature(rawBody, "deadbeef", secret)).toBe(false);
    expect(verifyPaystackSignature(rawBody, null, secret)).toBe(false);
  });

  it("initializes charges with subaccount split and minor units", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: true,
          data: {
            authorization_url: "https://checkout.paystack.com/test_auth",
            access_code: "acc_123",
            reference: "sp_ref_sub",
          },
        }),
        { status: 200 },
      ),
    );

    const provider = new PaystackProvider({
      secretKey: "sk_test_provider_key_mock",
      subaccountCode: "ACCT_merchant_123",
      transactionChargeMinor: 1500n,
      feeBearer: "subaccount",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const result = await provider.initializeCharge({
      reference: "sp_ref_sub",
      amountMinor: 50000n,
      currency: "NGN",
      customerEmail: "buyer@example.com",
      callbackUrl: "https://store.example.com/callback",
    });

    expect(result.accessCode).toBe("acc_123");
    const sentBody = JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body));
    expect(sentBody.amount).toBe("50000");
    expect(sentBody.subaccount).toBe("ACCT_merchant_123");
    expect(sentBody.transaction_charge).toBe(1500);
    expect(sentBody.bearer).toBe("subaccount");
  });

  it("verifies transaction response and maps statuses accurately", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: true,
          data: {
            id: 987654,
            reference: "sp_ref_v",
            status: "success",
            amount: 125000,
            fees: 1875,
            currency: "NGN",
            channel: "card",
            paid_at: "2026-12-30T01:00:00.000Z",
          },
        }),
        { status: 200 },
      ),
    );

    const provider = new PaystackProvider({
      secretKey: "sk_test_provider_key_mock",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const verified = await provider.verifyTransaction("sp_ref_v");
    expect(verified.status).toBe("succeeded");
    expect(verified.amountMinor).toBe(125000n);
    expect(verified.feesMinor).toBe(1875n);
    expect(mapPaystackStatus("abandoned")).toBe("failed");
    expect(mapPaystackStatus("reversed")).toBe("reversed");
    expect(mapPaystackStatus("ongoing")).toBe("pending");
  });

  it("sends Paystack refund payloads properly", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: true,
          data: { id: "rfnd_999", status: "processed", amount: 25000, currency: "NGN" },
        }),
        { status: 200 },
      ),
    );

    const provider = new PaystackProvider({
      secretKey: "sk_test_provider_key_mock",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const refund = await provider.createRefund({
      reference: "sp_ref_v",
      amountMinor: 25000n,
      currency: "NGN",
      merchantNote: "Partial refund test",
    });

    expect(refund.refundReference).toBe("rfnd_999");
    expect(refund.status).toBe("processed");
    expect(refund.amountMinor).toBe(25000n);
  });
});
