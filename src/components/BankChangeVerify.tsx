"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Landmark, ShieldCheck } from "lucide-react";
import { vendorApi } from "@/lib/api";

export interface BankChangeRequest {
  uuid: string;
  status: "pending_otp" | "pending_approval" | "approved" | "rejected" | "cancelled";
  bank_name?: string;
  masked_account?: string;
  bank_account_holder?: string;
  otp_expires_at?: string | null;
  review_note?: string | null;
  created_at?: string;
}

/** Modal: enter the emailed code that confirms a bank account change. */
export function BankChangeOtpModal({
  request,
  onClose,
  onVerified,
}: {
  request: Pick<BankChangeRequest, "uuid" | "masked_account" | "otp_expires_at">;
  onClose: () => void;
  onVerified: (message: string) => void;
}) {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code.trim())) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await vendorApi.verifyBankChange(request.uuid, code.trim());
      onVerified(res?.message || "Bank change confirmed. An admin will review it.");
    } catch (err: any) {
      setError(
        err?.response?.data?.errors?.otp?.[0] ||
          err?.response?.data?.message ||
          "That code did not work.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal modal-open">
      <form className="modal-box max-w-sm space-y-4" onSubmit={submit} noValidate>
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-primary" />
          <h3 className="font-bold text-lg">Confirm bank change</h3>
        </div>
        <p className="text-sm text-base-content/70">
          We emailed a 6-digit code to the account owner. Enter it to confirm the new account
          {request.masked_account ? ` (${request.masked_account})` : ""}. An admin then approves it before payouts
          use it. Your current account keeps receiving payouts until then.
        </p>
        {request.otp_expires_at && (
          <p className="text-xs text-base-content/50">
            Code expires {new Date(request.otp_expires_at).toLocaleTimeString()}. If it expires, save the bank
            details again to get a new code.
          </p>
        )}
        {error && <div className="alert alert-error text-sm py-2">{error}</div>}
        <input
          className="input input-bordered w-full text-center text-2xl tracking-[0.5em] font-mono"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          disabled={loading}
          aria-label="Verification code"
        />
        <div className="modal-action">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={loading}>
            Later
          </button>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? <span className="loading loading-spinner loading-sm" /> : "Confirm"}
          </button>
        </div>
      </form>
    </div>
  );
}

const STATUS_TEXT: Record<string, string> = {
  pending_otp: "Waiting for your email code",
  pending_approval: "Waiting for admin approval",
  approved: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

/** Banner listing open bank change requests, with "Enter code" for unconfirmed ones. */
export function BankChangeStatusBanner() {
  const [requests, setRequests] = useState<BankChangeRequest[]>([]);
  const [verifying, setVerifying] = useState<BankChangeRequest | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await vendorApi.getBankChangeRequests();
      setRequests((res?.data || []).filter((r: BankChangeRequest) => r.status === "pending_otp" || r.status === "pending_approval" || r.status === "rejected").slice(0, 3));
    } catch {
      setRequests([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (requests.length === 0 && !notice) return null;

  return (
    <div className="space-y-2">
      {notice && <div className="alert alert-success text-sm">{notice}</div>}
      {requests.map((r) => (
        <div key={r.uuid} className="alert text-sm flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Landmark className="w-4 h-4" />
            <span>
              Bank change to <strong>{r.bank_name}</strong> {r.masked_account}: {STATUS_TEXT[r.status] || r.status}
              {r.status === "rejected" && r.review_note ? ` (${r.review_note})` : ""}
            </span>
          </div>
          {r.status === "pending_otp" && (
            <button type="button" className="btn btn-xs btn-primary" onClick={() => setVerifying(r)}>
              Enter code
            </button>
          )}
        </div>
      ))}
      {verifying && (
        <BankChangeOtpModal
          request={verifying}
          onClose={() => setVerifying(null)}
          onVerified={(msg) => {
            setVerifying(null);
            setNotice(msg);
            load();
          }}
        />
      )}
    </div>
  );
}
