"use client";

import { useActionState, useState } from "react";
import { requestReturn, type ReturnState } from "@/app/(store)/account/orders/actions";
import { CANCEL_REASONS, RETURN_REASONS } from "@/lib/format";
import { usePrefs } from "@/components/prefs/PrefsProvider";

/** Reasons are submitted in English (the server checks them); only the label is translated. */
const reasonKey = (r: string) => `returns.reason.${r.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "")}`;

/** Cancel (before dispatch) or return (within the window after delivery). */
export function ReturnForm({ orderId, type, deadline }: { orderId: string; type: "RETURN" | "CANCEL"; deadline?: string }) {
  const [state, action, pending] = useActionState<ReturnState, FormData>(requestReturn, undefined);
  const [open, setOpen] = useState(false);
  const { t } = usePrefs();
  const reasons = type === "CANCEL" ? CANCEL_REASONS : RETURN_REASONS;

  if (state?.ok) return <p className="alert-ok">{state.ok}</p>;
  if (!open) {
    return (
      <div className="space-y-2">
        <button type="button" className="btn btn-outline btn-sm w-full" onClick={() => setOpen(true)}>
          {type === "CANCEL" ? t("returns.cancelBtn") : t("returns.returnBtn")}
        </button>
        {deadline && <p className="text-xs text-muted">{t("returns.openUntil", { date: deadline })}</p>}
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="type" value={type} />
      <div>
        <label className="label" htmlFor="reason">{type === "CANCEL" ? t("returns.whyCancel") : t("returns.whyReturn")}</label>
        <select id="reason" name="reason" className="input" required defaultValue="">
          <option value="" disabled>{t("returns.choose")}</option>
          {reasons.map((r) => <option key={r} value={r}>{t(reasonKey(r), r)}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="details">{t("returns.details")}</label>
        <textarea id="details" name="details" rows={3} maxLength={600} className="input" placeholder={type === "RETURN" ? t("returns.detailsPh") : ""} />
      </div>
      {type === "RETURN" && <p className="text-xs text-muted">{t("returns.note")}</p>}
      {state?.error && <p className="alert-error" role="alert">{state.error}</p>}
      <div className="flex gap-2">
        <button className="btn btn-primary btn-sm flex-1" disabled={pending}>{pending ? t("returns.sending") : type === "CANCEL" ? t("returns.confirmCancel") : t("returns.request")}</button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpen(false)}>{t("returns.back")}</button>
      </div>
    </form>
  );
}
