"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function MfaClientForm() {
  const router = useRouter();
  const [status, setStatus] = useState<"loading" | "enroll" | "verify" | "error">("loading");
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qrSvg, setQrSvg] = useState<string | null>(null);
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadFactors = useCallback(async () => {
    setStatus("loading");
    setErrorMsg(null);

    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) {
        setErrorMsg("Unable to check authenticator status. Please try again.");
        setStatus("error");
        return;
      }

      const verified = data.totp.find((f) => f.status === "verified");
      if (verified) {
        setFactorId(verified.id);
        setQrSvg(null);
        setTotpSecret(null);
        setStatus("verify");
        return;
      }

      // Clean up abandoned unverified TOTP factors so admins cannot hit the 5-factor lockout (F5).
      const unverifiedFactors = data.totp.filter((f) => f.status !== "verified");
      for (const stale of unverifiedFactors) {
        await supabase.auth.mfa.unenroll({ factorId: stale.id });
      }

      const enroll = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "StorePilot Admin Authenticator",
      });
      if (enroll.error || !enroll.data) {
        setErrorMsg(
          enroll.error?.message ?? "Could not start authenticator setup. Try retrying.",
        );
        setStatus("error");
        return;
      }

      setFactorId(enroll.data.id);
      setQrSvg(enroll.data.totp.qr_code);
      setTotpSecret(enroll.data.totp.secret);
      setStatus("enroll");
    } catch {
      setErrorMsg("Unexpected authenticator error. Please refresh and try again.");
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void loadFactors();
  }, [loadFactors]);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    if (!factorId) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const challenge = await supabase.auth.mfa.challenge({ factorId });
      if (challenge.error || !challenge.data) {
        setErrorMsg("Could not start verification challenge. Please try again.");
        setSubmitting(false);
        return;
      }
      const verify = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.data.id,
        code: code.trim(),
      });
      if (verify.error) {
        setErrorMsg("Invalid verification code. Enter the current 6-digit code from your app.");
        setSubmitting(false);
        return;
      }
      router.replace("/admin");
      router.refresh();
    } catch {
      setErrorMsg("Verification failed. Please try again.");
      setSubmitting(false);
    }
  }

  if (status === "loading") {
    return <p className="text-sm text-slate-400">Checking authenticator status...</p>;
  }

  if (status === "error") {
    return (
      <div className="space-y-4">
        {errorMsg ? <Alert tone="error">{errorMsg}</Alert> : null}
        <Button type="button" variant="secondary" onClick={() => void loadFactors()} className="w-full">
          Retry setup
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {errorMsg ? <Alert tone="error">{errorMsg}</Alert> : null}

      {status === "enroll" && qrSvg ? (
        <div className="space-y-3 rounded-lg border border-slate-700 bg-slate-800/50 p-4">
          <p className="text-sm text-slate-200">
            Scan this QR code with an authenticator app (Google Authenticator, 1Password, or
            Authy), or enter the setup key manually:
          </p>
          {qrSvg.startsWith("data:image/svg+xml") ? (
            <div className="inline-block rounded-lg bg-white p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrSvg}
                alt="StorePilot Admin TOTP QR Code"
                width={180}
                height={180}
              />
            </div>
          ) : null}
          {totpSecret ? (
            <p className="break-all font-mono text-xs text-slate-300">
              Setup key: {totpSecret}
            </p>
          ) : null}
        </div>
      ) : null}

      <form onSubmit={handleVerify} className="space-y-4">
        <div>
          <Label htmlFor="mfaCode" className="text-slate-200">
            6-digit verification code
          </Label>
          <Input
            id="mfaCode"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            placeholder="000000"
            className="mt-1.5 border-slate-700 bg-slate-900 font-mono text-white placeholder:text-slate-500"
          />
        </div>

        <Button type="submit" disabled={submitting || code.length !== 6} className="w-full">
          {submitting ? "Verifying..." : "Verify and continue"}
        </Button>
      </form>
    </div>
  );
}
