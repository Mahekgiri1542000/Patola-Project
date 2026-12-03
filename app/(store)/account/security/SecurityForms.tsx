"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { Field, PasswordField } from "@/components/forms/Field";
import { usePrefs } from "@/components/prefs/PrefsProvider";
import { changePassword, confirmTotpSetup, disableTotp, startTotpSetup, type FormState } from "../actions";

/**
 * One component for both states, so it stays mounted when the page refreshes
 * after 2FA is turned on, and the one-time backup codes stay visible.
 */
export function TwoFactorPanel({ enabled, isAdmin, mfa }: { enabled: boolean; isAdmin: boolean; mfa: boolean }) {
  return <TotpSetup isAdmin={isAdmin} enabled={enabled} mfa={mfa} />;
}

function TotpSetup({ isAdmin, enabled, mfa }: { isAdmin: boolean; enabled: boolean; mfa: boolean }) {
  const { t } = usePrefs();
  const [setup, setSetup] = useState<{ qr: string; secret: string } | null>(null);
  const [err, setErr] = useState<string>();
  const [starting, startTransition] = useTransition();
  const [state, action, pending] = useActionState(confirmTotpSetup, undefined);

  if (state?.backupCodes) {
    return (
      <div className="space-y-4">
        <p className="alert-ok">{t("account.sec.2faIsOn")}</p>
        <div className="border border-marigold/60 bg-marigold-soft p-6">
          <h3 className="font-display text-2xl">{t("account.sec.backupTitle")}</h3>
          <p className="mb-3 text-sm text-muted">{t("account.sec.backupBody")}</p>
          <ul className="grid grid-cols-2 gap-2 font-mono text-sm">
            {state.backupCodes.map((c) => <li key={c} className="bg-paper px-3 py-2">{c}</li>)}
          </ul>
        </div>
        {isAdmin && <Link href="/admin" className="btn btn-primary">{t("account.sec.continueAdmin")}</Link>}
      </div>
    );
  }

  if (enabled) {
    if (isAdmin) return mfa ? <Link href="/admin" className="btn btn-primary">{t("account.sec.openAdmin")}</Link> : null;
    return <DisableTotpForm />;
  }

  if (!setup) {
    return (
      <div className="space-y-3">
        {err && <p className="alert-error">{err}</p>}
        <button
          className="btn btn-primary"
          disabled={starting}
          onClick={() =>
            startTransition(async () => {
              const r = await startTotpSetup();
              if ("error" in r) setErr(r.error);
              else setSetup(r);
            })
          }
        >
          {starting ? t("account.sec.preparing") : t("account.sec.setup")}
        </button>
      </div>
    );
  }

  return (
    <div className="grid items-start gap-6 sm:grid-cols-[220px_1fr]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={setup.qr} alt={t("account.sec.qrAlt")} width={220} height={220} className="border border-line bg-white p-2" />
      <form action={action} className="space-y-3">
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>{t("account.sec.step1")}</li>
          <li>{t("account.sec.step2")} <code className="bg-sand px-1.5 py-0.5 font-mono break-all">{setup.secret}</code></li>
          <li>{t("account.sec.step3")}</li>
        </ol>
        <Field id="setup-code" name="code" label={t("account.sec.code6")} icon="key" required inputMode="numeric" pattern="\d{6}" maxLength={6} autoComplete="one-time-code" className="[&_input]:font-mono [&_input]:text-xl [&_input]:tracking-[0.4em]" />
        {state?.error && <p className="alert-error">{state.error}</p>}
        <button className="btn btn-primary w-full" disabled={pending}>{pending ? t("account.sec.checking") : t("account.sec.verifyTurnOn")}</button>
      </form>
    </div>
  );
}

export function DisableTotpForm() {
  const { t } = usePrefs();
  const [state, action, pending] = useActionState<FormState, FormData>(disableTotp, undefined);
  if (state?.ok) return <p className="alert-ok">{state.ok}</p>;
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <Field id="dcode" name="code" label={t("account.sec.currentCode")} icon="key" required inputMode="numeric" maxLength={6} className="flex-1" />
      <button className="btn btn-outline" disabled={pending}>{t("account.sec.turnOff")}</button>
      {state?.error && <p className="alert-error w-full">{state.error}</p>}
    </form>
  );
}

export function ChangePasswordForm() {
  const { t } = usePrefs();
  const [state, action, pending] = useActionState<FormState, FormData>(changePassword, undefined);
  return (
    <form action={action} className="grid gap-x-10 gap-y-7 sm:grid-cols-2">
      <PasswordField id="current" name="current" label={t("account.sec.currentPw")} required autoComplete="current-password" />
      <PasswordField id="newpw" name="password" label={t("account.sec.newPw")} required minLength={10} autoComplete="new-password" hint={t("account.pwHint")} />
      {state?.error && <p className="alert-error sm:col-span-2">{state.error}</p>}
      {state?.ok && <p className="alert-ok sm:col-span-2">{state.ok}</p>}
      <div className="sm:col-span-2"><button className="btn btn-primary" disabled={pending}>{pending ? t("account.sec.saving") : t("account.sec.updatePw")}</button></div>
    </form>
  );
}
