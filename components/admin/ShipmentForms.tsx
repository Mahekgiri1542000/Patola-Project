"use client";

import { useActionState } from "react";
import { addShipmentEvent, saveShipment, type AdminFormState } from "@/app/admin/actions";
import { COURIERS, SHIPMENT_LABELS, SHIPMENT_STATUSES } from "@/lib/format";

export function ShipmentForm({ id, courier, trackingNumber, trackingUrl }: { id: string; courier: string | null; trackingNumber: string | null; trackingUrl: string | null }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(saveShipment, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <div>
        <label className="label" htmlFor="courier">Courier</label>
        <select id="courier" name="courier" className="input" defaultValue={courier ?? "Delhivery"}>
          {COURIERS.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="trackingNumber">Tracking / AWB number</label>
        <input id="trackingNumber" name="trackingNumber" className="input font-mono" required defaultValue={trackingNumber ?? ""} />
      </div>
      <div>
        <label className="label" htmlFor="trackingUrl">Courier tracking link (optional)</label>
        <input id="trackingUrl" name="trackingUrl" type="url" className="input" defaultValue={trackingUrl ?? ""} placeholder="https://…" />
      </div>
      {!trackingNumber && <p className="text-xs text-muted">Saving marks the order as shipped and starts its tracking timeline.</p>}
      {state?.error && <p className="alert-error">{state.error}</p>}
      {state?.ok && <p className="alert-ok">{state.ok}</p>}
      <button className="btn btn-primary w-full" disabled={pending}>{pending ? "Saving…" : trackingNumber ? "Update shipment" : "Mark as shipped"}</button>
    </form>
  );
}

export function ShipmentEventForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(addShipmentEvent, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="ev-status">Update</label>
          <select id="ev-status" name="status" className="input" defaultValue="IN_TRANSIT">
            {SHIPMENT_STATUSES.map((s) => <option key={s} value={s}>{SHIPMENT_LABELS[s]}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="ev-location">Location</label>
          <input id="ev-location" name="location" className="input" maxLength={80} placeholder="Surat hub" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="ev-note">Note for the customer (optional)</label>
        <input id="ev-note" name="note" className="input" maxLength={200} placeholder="Expected tomorrow by 7 pm" />
      </div>
      <div>
        <label className="label" htmlFor="ev-time">When (blank = now)</label>
        <input id="ev-time" name="occurredAt" type="datetime-local" className="input" />
      </div>
      <p className="text-xs text-muted">“Delivered” also completes the order{" "}and marks cash-on-delivery orders paid.</p>
      {state?.error && <p className="alert-error">{state.error}</p>}
      {state?.ok && <p className="alert-ok">{state.ok}</p>}
      <button className="btn btn-outline w-full" disabled={pending}>{pending ? "Adding…" : "Add tracking update"}</button>
    </form>
  );
}
