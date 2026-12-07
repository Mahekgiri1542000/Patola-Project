"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import type { AdminFormState } from "@/app/admin/actions";
import { saveOffer } from "@/app/admin/offers/actions";
import { offerLabel, tEn } from "@/lib/offers";
import { formatINR } from "@/lib/format";

export type OfferValues = {
  id?: string; name?: string; type?: string; buyQty?: number; getQty?: number; percent?: number; amountOff?: number | null;
  minSubtotal?: number; categoryId?: string | null; productId?: string | null; startsAt?: string | null; endsAt?: string | null;
  showOnProduct?: boolean; active?: boolean;
};

const KINDS = [
  { value: "BOGO", label: "Buy X, get Y", hint: "Buy one get one free, buy 2 get 1 at 50% off… The cheapest pieces are the discounted ones." },
  { value: "BULK", label: "Quantity discount", hint: "A percentage off when the customer buys at least a set number of pieces." },
  { value: "CART", label: "Spend & save", hint: "Money or a percentage off when the bag reaches an amount. No code needed." },
];

const toLocal = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export function OfferForm({ offer, categories, products }: { offer?: OfferValues; categories: { id: string; name: string }[]; products: { id: string; name: string; sku: string }[] }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(saveOffer, undefined);
  const o = offer ?? {};
  const [type, setType] = useState(o.type ?? "BOGO");
  const [buy, setBuy] = useState(String(o.buyQty ?? (o.type === "BULK" ? 3 : 1)));
  const [get, setGet] = useState(String(o.getQty ?? 1));
  const [percent, setPercent] = useState(String(o.percent || (type === "BOGO" ? 100 : 10)));
  const [cartBy, setCartBy] = useState(o.amountOff ? "amount" : "percent");
  const [amount, setAmount] = useState(String(o.amountOff ?? ""));
  const [min, setMin] = useState(String(o.minSubtotal ?? 0));
  const [scope, setScope] = useState(o.productId ? "product" : o.categoryId ? "category" : "all");

  const preview = offerLabel(
    { type, buyQty: Number(buy) || 1, getQty: Number(get) || 1, percent: Number(percent) || 0, amountOff: type === "CART" && cartBy === "amount" ? Number(amount) || 0 : null, minSubtotal: Number(min) || 0 },
    tEn,
    formatINR,
  );

  return (
    <form action={action} className="grid gap-6 lg:grid-cols-[1fr_320px]">
      {o.id && <input type="hidden" name="id" value={o.id} />}
      <input type="hidden" name="type" value={type} />
      <div className="space-y-6">
        <section className="card space-y-4 p-6">
          <div>
            <label className="label" htmlFor="name">Offer name (for you)</label>
            <input id="name" name="name" className="input" required maxLength={60} defaultValue={o.name} placeholder="e.g. Diwali buy 2 get 1" />
          </div>
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Kind of offer">
            {KINDS.map((k) => (
              <label key={k.value} className={`cursor-pointer rounded-lg border p-3 text-sm ${type === k.value ? "border-maroon bg-marigold-soft/40" : "border-line hover:border-ink/40"}`}>
                <span className="flex items-center gap-2 font-medium">
                  <input type="radio" name="kind" value={k.value} checked={type === k.value} className="accent-maroon"
                    onChange={() => { setType(k.value); if (k.value === "BOGO") setPercent("100"); else if (Number(percent) > 90) setPercent("10"); if (k.value === "BULK" && Number(buy) < 2) setBuy("3"); }} />
                  {k.label}
                </span>
                <span className="mt-1 block text-xs text-muted">{k.hint}</span>
              </label>
            ))}
          </div>
        </section>

        <section className="card space-y-4 p-6">
          <h2 className="font-display text-lg text-maroon">The deal</h2>
          {type === "BOGO" && (
            <div className="grid gap-4 sm:grid-cols-3">
              <div><label className="label" htmlFor="buyQty">Customer buys</label><input id="buyQty" name="buyQty" type="number" min={1} max={20} required className="input" value={buy} onChange={(e) => setBuy(e.target.value)} /></div>
              <div><label className="label" htmlFor="getQty">and gets</label><input id="getQty" name="getQty" type="number" min={1} max={20} required className="input" value={get} onChange={(e) => setGet(e.target.value)} /></div>
              <div>
                <label className="label" htmlFor="percent">at % off</label>
                <input id="percent" name="percent" type="number" min={1} max={100} required className="input" value={percent} onChange={(e) => setPercent(e.target.value)} />
                <p className="mt-1 text-xs text-muted">100 = free</p>
              </div>
            </div>
          )}
          {type === "BULK" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className="label" htmlFor="buyQty">Minimum pieces</label><input id="buyQty" name="buyQty" type="number" min={2} max={20} required className="input" value={buy} onChange={(e) => setBuy(e.target.value)} /></div>
              <div><label className="label" htmlFor="percent">% off those pieces</label><input id="percent" name="percent" type="number" min={1} max={90} required className="input" value={percent} onChange={(e) => setPercent(e.target.value)} /></div>
            </div>
          )}
          {type === "CART" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className="label" htmlFor="minSubtotal">When the bag reaches ₹</label><input id="minSubtotal" name="minSubtotal" type="number" min={0} className="input" value={min} onChange={(e) => setMin(e.target.value)} /></div>
              <div>
                <span className="label">Customer saves</span>
                <div className="flex gap-2">
                  <select aria-label="Saving type" className="input w-28" value={cartBy} onChange={(e) => setCartBy(e.target.value)}>
                    <option value="percent">%</option>
                    <option value="amount">₹</option>
                  </select>
                  {cartBy === "percent" ? (
                    <input name="percent" type="number" min={1} max={90} required className="input" aria-label="Percent off" value={percent} onChange={(e) => setPercent(e.target.value)} />
                  ) : (
                    <input name="amountOff" type="number" min={1} required className="input" aria-label="Rupees off" value={amount} onChange={(e) => setAmount(e.target.value)} />
                  )}
                </div>
              </div>
            </div>
          )}
          <p className="rounded-lg bg-teal-soft/60 p-3 text-sm">Customers see: <b>{preview}</b></p>
        </section>

        <section className="card space-y-4 p-6">
          <h2 className="font-display text-lg text-maroon">Which products</h2>
          <div className="flex flex-wrap gap-4 text-sm">
            {[["all", "Everything"], ["category", "One category"], ["product", "One product"]].map(([v, l]) => (
              <label key={v} className="flex items-center gap-2"><input type="radio" name="scope" value={v} checked={scope === v} onChange={() => setScope(v)} className="accent-maroon" />{l}</label>
            ))}
          </div>
          {scope === "category" && (
            <select name="categoryId" aria-label="Category" className="input" required defaultValue={o.categoryId ?? ""}>
              <option value="" disabled>Choose a category…</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          {scope === "product" && (
            <select name="productId" aria-label="Product" className="input" required defaultValue={o.productId ?? ""}>
              <option value="" disabled>Choose a product…</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
            </select>
          )}
          <p className="text-xs text-muted">Bundles count as one piece at the bundle price. If several offers apply, the customer gets the one that saves most; coupons can still be added on top.</p>
        </section>
      </div>

      <div className="space-y-6">
        <section className="card space-y-4 p-6">
          <div className="flex items-center justify-between"><label htmlFor="active" className="text-sm font-medium">Offer is on</label><input id="active" name="active" type="checkbox" defaultChecked={o.active ?? true} className="h-5 w-5 accent-maroon" /></div>
          <div className="flex items-center justify-between"><label htmlFor="showOnProduct" className="text-sm font-medium">Show on product pages</label><input id="showOnProduct" name="showOnProduct" type="checkbox" defaultChecked={o.showOnProduct ?? true} className="h-5 w-5 accent-maroon" /></div>
          <div><label className="label" htmlFor="startsAt">Starts (optional)</label><input id="startsAt" name="startsAt" type="datetime-local" className="input" defaultValue={toLocal(o.startsAt)} /></div>
          <div><label className="label" htmlFor="endsAt">Ends (optional)</label><input id="endsAt" name="endsAt" type="datetime-local" className="input" defaultValue={toLocal(o.endsAt)} /></div>
        </section>
        {state?.error && <p className="alert-error" role="alert">{state.error}</p>}
        {state?.ok && <p className="alert-ok">{state.ok}</p>}
        <div className="flex gap-3">
          <button className="btn btn-primary flex-1" disabled={pending}>{pending ? "Saving…" : o.id ? "Save offer" : "Create offer"}</button>
          <Link href="/admin/offers" className="btn btn-outline">Cancel</Link>
        </div>
      </div>
    </form>
  );
}
