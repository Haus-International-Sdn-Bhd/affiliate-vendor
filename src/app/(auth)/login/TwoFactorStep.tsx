"use client";

import React, { useState } from "react";
import { ShieldCheck, Mail, ArrowLeft } from "lucide-react";
import { vendorApi } from "@/lib/api";

/** What /v1/auth/login returns when the account has two-step sign-in on. */
export interface TwoFactorChallenge {
  require_2fa: true;
  method: "authenticator" | "email";
  message?: string;
  temp_token?: string;
  otp_key?: string;
  email_masked?: string;
  fallback_available?: boolean;
}

interface Props {
  challenge: TwoFactorChallenge;
  /** Email-only accounts finish by signing in again with the code (the API has no temp token for them). */
  credentials: { email?: string; username?: string; password: string };
  onSuccess: (response: any) => void;
  onCancel: () => void;
}

export default function TwoFactorStep({ challenge, credentials, onSuccess, onCancel }: Props) {
  const [method, setMethod] = useState<"authenticator" | "email">(challenge.method);
  const [otpKey, setOtpKey] = useState<string | undefined>(challenge.otp_key);
  const [message, setMessage] = useState(challenge.message || "");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (trimmed.length < 6) {
      setError("Enter the 6-digit code.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = challenge.temp_token
        ? await vendorApi.verify2FA({ temp_token: challenge.temp_token, code: trimmed, type: method, otp_key: otpKey })
        : await vendorApi.login({ ...credentials, otp: trimmed, otp_key: otpKey || "" });
      if (response?.require_2fa && !(response?.access_token || response?.token)) {
        setError(response?.error || response?.message || "That code did not work. Try again.");
        return;
      }
      onSuccess(response);
    } catch (err: any) {
      setError(err.response?.data?.message || err.response?.data?.error || "That code did not work. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const useEmailInstead = async () => {
    if (!challenge.temp_token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await vendorApi.request2FAEmailFallback(challenge.temp_token);
      setMethod("email");
      setOtpKey(res?.otp_key);
      setMessage(res?.message || `Code sent to ${res?.email_masked || "your email"}`);
      setCode("");
    } catch (err: any) {
      setError(err.response?.data?.message || "Could not send an email code.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="flex flex-col items-center text-center gap-2">
        {method === "email" ? <Mail className="w-8 h-8 text-primary" /> : <ShieldCheck className="w-8 h-8 text-primary" />}
        <h2 className="font-bold text-lg">Two-step sign-in</h2>
        <p className="text-sm text-base-content/70">
          {message || (method === "email" ? "Enter the code we emailed you." : "Enter the 6-digit code from your authenticator app.")}
        </p>
      </div>

      {error && <div className="alert alert-error text-sm py-2 px-3 rounded-lg">{error}</div>}

      <input
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        maxLength={8}
        className="input input-bordered w-full text-center text-2xl tracking-[0.5em] font-mono"
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\s/g, ""))}
        disabled={loading}
        aria-label="Verification code"
      />

      <button type="submit" className="btn btn-primary w-full" disabled={loading}>
        {loading ? <span className="loading loading-spinner loading-sm" /> : "Verify and sign in"}
      </button>

      <div className="flex items-center justify-between text-xs">
        <button type="button" className="link link-hover inline-flex items-center gap-1" onClick={onCancel} disabled={loading}>
          <ArrowLeft className="w-3 h-3" /> Back
        </button>
        {method === "authenticator" && challenge.fallback_available && (
          <button type="button" className="link link-primary" onClick={useEmailInstead} disabled={loading}>
            Email me a code instead
          </button>
        )}
      </div>
    </form>
  );
}
