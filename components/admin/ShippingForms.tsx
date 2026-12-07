"use client";

import { useActionState, useState } from "react";
import type { AdminFormState } from "@/app/admin/actions";
import { deleteZone, saveZone } from "@/app/admin/shipping/actions";
import { ANYWHERE, COUNTRIES, countryName } from "@/lib/shipping-rates";
import { formatINR } from "@/lib/format";

const Msg = ({ s }: { s: AdminFormState }) =>
  s?.error ? <p className="alert-error mt-3">{s.error}</p> : s?.ok ? <p className="alert-ok mt-3">{s.ok}</p> : null;

export type ZoneRow = {
  id: string; name: string; countries: string[]; fee: number; perExtraItem: number; freeAbove: number | null;
  minDays: number; maxDays: number; codAllowed: boolean; active: boolean; sortOrder: number; orders: number;
};

const label = (c: string) => (c === ANYWHERE ? "Every other country" : countryName(c));

/** What a zone charges, in one line. */
export function zoneSummary(z: Pick<ZoneRow, "fee" | "perExtraItem" | "freeAbove" | "minDays" | "maxDays">) {
  const parts = [z.fee ? `${formatINR(z.fee)} for the first piece` : "Free delivery"];
  if (z.fee && z.perExtraItem) parts.push(`+ ${formatINR(z.perExtraItem)} each extra piece`);
  if (z.fee && z.freeAbove !== null) parts.push(`free above ${formatINR(z.freeAbove)}`);
  parts.push(`${z.minDays}–${z.maxDays} days`);
  return parts.join(" · ");
}

/** Add a zone, or edit one: countries, charges, delivery time, cash on delivery, on/off. */
export function ZoneForm({ zone, taken, children }: { zone?: ZoneRow; taken: Record<string, string>; children?: React.ReactNode }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(saveZone, undefined);
  const [delState, delAction, deleting] = useActionState<AdminFormState, FormData>(deleteZone, undefined);
  const [open, setOpen] = useState(!zone);
  const [picked, setPicked] = useState<string[]>(zone?.countries ?? []);
  const [fee, setFee] = useState(String(zone?.fee ?? ""));
  const toggle = (c: string) => setPicked((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]));

  if (zone && !open) {
    return (
      <div className="card p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-2xl">{zone.name}</h2>
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] ${zone.active ? "bg-teal-soft text-teal" : "bg-sand text-muted"}`}>{zone.active ? "On" : "Off"}</span>
          {zone.codAllowed && <span className="rounded-full bg-marigold-soft px-2.5 py-0.5 text-[11px] text-[#7a5300]">Cash on delivery</span>}
          <span className="ml-auto text-xs text-muted">{zone.orders} order{zone.orders === 1 ? "" : "s"}</span>
        </div>
        <p className="mt-2 text-sm">{zoneSummary(zone)}</p>
        <p className="mt-1 text-sm text-muted">{zone.countries.map(label).join(", ")}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpen(true)}>Edit</button>
          {children}
        </div>
        <Msg s={state} />
      </div>
    );
  }

  const options = [...COUNTRIES, ANYWHERE];
  return (
    <div className="card p-5">
      <form action={action} key={zone ? undefined : state?.ok} className="space-y-5">
        {zone && <input type="hidden" name="id" value={zone.id} />}
        <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
          <div>
            <label className="label" htmlFor={`name-${zone?.id ?? "new"}`}>Zone name</label>
            <input id={`name-${zone?.id ?? "new"}`} name="name" className="input" required maxLength={40} defaultValue={zone?.name} placeholder="e.g. Europe" />
          </div>
          <div>
            <label className="label" htmlFor={`sort-${zone?.id ?? "new"}`}>Order in list</label>
            <input id={`sort-${zone?.id ?? "new"}`} name="sortOrder" type="number" min={0} max={999} className="input" defaultValue={zone?.sortOrder ?? 10} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor={`fee-${zone?.id ?? "new"}`}>Charge for first piece (₹)</label>
            <input id={`fee-${zone?.id ?? "new"}`} name="fee" type="number" min={0} max={100000} required className="input" value={fee} onChange={(e) => setFee(e.target.value)} />
            <p className="mt-1 text-xs text-muted">0 = free delivery</p>
          </div>
          <div>
            <label className="label" htmlFor={`extra-${zone?.id ?? "new"}`}>Each extra piece (₹)</label>
            <input id={`extra-${zone?.id ?? "new"}`} name="perExtraItem" type="number" min={0} max={50000} className="input" defaultValue={zone?.perExtraItem ?? 0} disabled={fee === "0"} />
          </div>
          <div>
            <label className="label" htmlFor={`free-${zone?.id ?? "new"}`}>Free above (₹)</label>
            <input id={`free-${zone?.id ?? "new"}`} name="freeAbove" type="number" min={0} className="input" defaultValue={zone?.freeAbove ?? ""} placeholder="Never" disabled={fee === "0"} />
            <p className="mt-1 text-xs text-muted">Bag total before coupons. Empty = never free.</p>
          </div>
          <div>
            <label className="label" htmlFor={`min-${zone?.id ?? "new"}`}>Delivery: quickest (days)</label>
            <input id={`min-${zone?.id ?? "new"}`} name="minDays" type="number" min={0} max={90} required className="input" defaultValue={zone?.minDays ?? 7} />
          </div>
          <div>
            <label className="label" htmlFor={`max-${zone?.id ?? "new"}`}>Delivery: longest (days)</label>
            <input id={`max-${zone?.id ?? "new"}`} name="maxDays" type="number" min={0} max={120} required className="input" defaultValue={zone?.maxDays ?? 14} />
          </div>
          <div className="flex flex-col justify-end gap-2 pb-1 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" name="codAllowed" defaultChecked={zone?.codAllowed ?? false} /> Allow cash on delivery</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={zone?.active ?? true} /> Zone is on (customers can order)</label>
          </div>
        </div>

        <fieldset>
          <legend className="label">Countries in this zone <span className="font-normal text-muted">({picked.length} ticked)</span></legend>
          <div className="mt-2 grid max-h-64 grid-cols-2 gap-x-4 gap-y-1.5 overflow-y-auto rounded-lg border border-line p-3 text-sm sm:grid-cols-3 lg:grid-cols-4" data-lenis-prevent>
            {options.map((c) => {
              const other = taken[c];
              return (
                <label key={c} className={`flex items-center gap-2 ${other ? "text-muted/60" : ""} ${c === ANYWHERE ? "col-span-full mt-2 border-t border-line pt-2 font-medium" : ""}`} title={other ? `In the “${other}” zone` : undefined}>
                  <input type="checkbox" name="country" value={c} checked={picked.includes(c)} disabled={!!other} onChange={() => toggle(c)} />
                  {label(c)}{c !== ANYWHERE && <span className="font-mono text-[10px] text-muted">{c}</span>}
                  {other && <span className="text-[10px]">· {other}</span>}
                </label>
              );
            })}
          </div>
          <p className="mt-1 text-xs text-muted">“Every other country” covers every listed country that isn’t in another zone (India always needs its own zone).</p>
        </fieldset>

        <div className="flex flex-wrap gap-2">
          <button className="btn btn-gold btn-sm" disabled={pending}>{pending ? "Saving…" : zone ? "Save zone" : "Add zone"}</button>
          {zone && <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpen(false)}>Close</button>}
        </div>
        <Msg s={state} />
      </form>
      {zone && (
        <form action={delAction} className="mt-4 border-t border-line pt-4" onSubmit={(e) => { if (!confirm(`Delete the “${zone.name}” zone? Customers in its countries won't be able to order until another zone covers them.`)) e.preventDefault(); }}>
          <input type="hidden" name="id" value={zone.id} />
          <button className="text-xs text-[#7d1b1b] underline" disabled={deleting}>Delete this zone</button>
          <Msg s={delState} />
        </form>
      )}
    </div>
  );
}
