"use client";

import { useActionState } from "react";
import { updateReturn, type AdminFormState } from "@/app/admin/actions";
import { RETURN_STATUSES } from "@/lib/format";

const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

type R = { id: string; type: string; status: string; refundAmount: number | null; refundRef: string | null; adminNote: string | null; restocked: boolean };

export function ReturnUpdateForm({ r, orderTotal }: { r: R; orderTotal: number }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(updateReturn, undefined);
  const done = r.status === "REFUNDED" || r.status === "REJECTED";
  return (
    <form action={action} className="grid items-end gap-3 md:grid-cols-[150px_130px_1fr_1.5fr_auto]">
      <input type="hidden" name="id" value={r.id} />
      <div>
        <label className="label" htmlFor={`st-${r.id}`}>Status</label>
        <select id={`st-${r.id}`} name="status" defaultValue={r.status} className="input">
          {RETURN_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`amt-${r.id}`}>Refund ₹</label>
        <input id={`amt-${r.id}`} name="refundAmount" type="number" min={0} max={orderTotal} defaultValue={r.refundAmount ?? orderTotal} className="input" />
      </div>
      <div>
        <label className="label" htmlFor={`ref-${r.id}`}>UTR / reference</label>
        <input id={`ref-${r.id}`} name="refundRef" defaultValue={r.refundRef ?? ""} maxLength={60} className="input font-mono" />
      </div>
      <div>
        <label className="label" htmlFor={`note-${r.id}`}>Note to customer</label>
        <input id={`note-${r.id}`} name="adminNote" defaultValue={r.adminNote ?? ""} maxLength={400} className="input" />
      </div>
      <button className="btn btn-primary btn-sm" disabled={pending}>{pending ? "…" : "Save"}</button>
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted md:col-span-5">
        {r.type === "RETURN" &&
          (r.restocked ? (
            <span>✓ Items returned to stock</span>
          ) : (
            <label className="flex items-center gap-2">
              <input type="checkbox" name="restock" defaultChecked className="accent-maroon" /> Put items back in stock when received
            </label>
          ))}
        {!done && <span>Setting “Refunded” marks the order’s payment as refunded.</span>}
        {state?.error && <span className="alert-error">{state.error}</span>}
        {state?.ok && <span className="alert-ok">{state.ok}</span>}
      </div>
    </form>
  );
}
