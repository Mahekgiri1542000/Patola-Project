"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePrefs } from "@/components/prefs/PrefsProvider";
import { sendCheckoutCode, verifyCheckoutCode } from "./actions";

/*
  The mobile-number check at checkout. Shown only when this payment method needs it
  and the number hasn't been verified before. On success it puts a short-lived signed
  token in the form (name="otpToken"); the server checks it again when the order is placed.
*/
export function PhoneVerify({ phone, needed, mode, onVerified }: { phone: string; needed: boolean; mode: "cod" | "all"; onVerified: (ok: boolean) => void }) {
  const { t } = usePrefs();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [token, setToken] = useState<{ phone: string; value: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [pending, start] = useTransition();
  const codeInput = useRef<HTMLInputElement>(null);

  const valid = /^[6-9]\d{9}$/.test(phone);
  const verified = token?.phone === phone;

  // A changed number needs its own code.
  useEffect(() => {
    if (sentTo && sentTo !== phone) { setSentTo(null); setCode(""); setError(null); }
  }, [phone, sentTo]);
  useEffect(() => onVerified(verified), [verified, onVerified]);
  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const send = () =>
    start(async () => {
      setError(null);
      const res = await sendCheckoutCode(phone);
      if (res.error) return setError(res.error);
      setSentTo(phone);
      setWait(res.resendIn ?? 30);
      setTimeout(() => codeInput.current?.focus(), 50);
    });

  const verify = (c = code) =>
    start(async () => {
      setError(null);
      const res = await verifyCheckoutCode(phone, c);
      if (res.error || !res.token) return setError(res.error ?? t("otp.err.expired"));
      setToken({ phone, value: res.token });
    });

  if (!needed && !verified) return null;

  if (verified) {
    return (
      <div className="sm:col-span-2 flex items-center gap-3 border border-teal/30 bg-teal-soft px-4 py-3 text-sm text-teal" role="status">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="m5 12 5 5 9-10" /></svg>
        {t("otp.verified")}
        <input type="hidden" name="otpToken" value={token!.value} />
      </div>
    );
  }

  return (
    <div className="sm:col-span-2 space-y-4 border border-maroon/25 bg-maroon-soft/40 p-5">
      <div>
        <p className="text-[15px] font-medium">{t("otp.title")}</p>
        <p className="mt-1 text-sm text-muted">{t(mode === "all" ? "otp.whyAll" : "otp.why")}</p>
      </div>

      {sentTo !== phone ? (
        <button type="button" className="btn btn-primary btn-sm" onClick={send} disabled={!valid || pending}>
          {pending ? "…" : t("otp.send")}
        </button>
      ) : (
        <div className="space-y-3">
          <p className="text-sm">{t("otp.sent", { phone: `+91 ${phone.slice(0, 5)} ${phone.slice(5)}` })}</p>
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={codeInput}
              value={code}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                setCode(v);
                if (v.length === 6) verify(v);
              }}
              onKeyDown={(e) => {
                // Enter here checks the code instead of submitting the whole order form.
                if (e.key === "Enter") { e.preventDefault(); if (code.length === 6) verify(); }
              }}
              inputMode="numeric"
              autoComplete="one-time-code"
              aria-label={t("otp.code")}
              placeholder="••••••"
              className="input w-40 text-center font-mono text-xl tracking-[0.4em]"
            />
            <button type="button" className="btn btn-primary btn-sm" onClick={() => verify()} disabled={code.length !== 6 || pending}>
              {pending ? t("otp.verifying") : t("otp.verify")}
            </button>
            <button type="button" className="text-sm text-maroon underline-offset-4 hover:underline disabled:text-muted disabled:no-underline" onClick={send} disabled={wait > 0 || pending}>
              {wait > 0 ? t("otp.resendIn", { s: wait }) : t("otp.resend")}
            </button>
          </div>
        </div>
      )}
      {!valid && <p className="text-xs text-muted">{t("otp.err.phone")}</p>}
      {error && <p className="alert-error" role="alert">{error}</p>}
    </div>
  );
}
