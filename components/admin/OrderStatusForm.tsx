"use client";

import { useActionState } from "react";
import { updateOrder, type AdminFormState } from "@/app/admin/actions";
import { ORDER_STATUSES, PAYMENT_STATUSES } from "@/lib/format";

const label = (s: string) => (s.charAt(0) + s.slice(1).toLowerCase()).replace(/_/g, " ");

export function OrderStatusForm({ id, status, paymentStatus }: { id: string; status: string; paymentStatus: string }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(updateOrder, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <div>
        <label className="label" htmlFor="status">Fulfilment</label>
        <select id="status" name="status" defaultValue={status} className="input">
          {ORDER_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="paymentStatus">Payment</label>
        <select id="paymentStatus" name="paymentStatus" defaultValue={paymentStatus} className="input">
          {PAYMENT_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
      </div>
      <p className="text-xs text-muted">Cancelling returns the items to stock automatically.</p>
      {state?.error && <p className="alert-error">{state.error}</p>}
      {state?.ok && <p className="alert-ok">{state.ok}</p>}
      <button className="btn btn-primary w-full" disabled={pending}>{pending ? "Saving…" : "Save changes"}</button>
    </form>
  );
}
