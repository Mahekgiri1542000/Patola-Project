"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { saveCoupon, type AdminFormState } from "@/app/admin/actions";
import { describeCoupon } from "@/lib/format";

export type CouponInput = {
  id?: string; code?: string; description?: string | null; type?: string; value?: number; minSubtotal?: number;
  maxDiscount?: number | null; startsAt?: string | null; endsAt?: string | null; usageLimit?: number | null;
  perCustomerLimit?: number | null; categoryId?: string | null; showOnProduct?: boolean; active?: boolean; usedCount?: number;
};

// datetime-local wants local wall-clock time; the store's server runs in the same zone (IST).
const toLocal = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export function CouponForm({ coupon, categories }: { coupon?: CouponInput; categories: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(saveCoupon, undefined);
  const c = coupon ?? {};
  const [type, setType] = useState(c.type ?? "PERCENT");
  const [value, setValue] = useState(String(c.value ?? 10));
  const [min, setMin] = useState(String(c.minSubtotal ?? 0));
  const [cap, setCap] = useState(c.maxDiscount ? String(c.maxDiscount) : "");
  const [code, setCode] = useState(c.code ?? "");

  const preview = Number(value) > 0 ? describeCoupon({ type, value: Number(value), minSubtotal: Number(min) || 0, maxDiscount: cap ? Number(cap) : null }) : "";

  return (
    <form action={action} className="grid gap-6 lg:grid-cols-[1fr_320px]">
      {c.id && <input type="hidden" name="id" value={c.id} />}
      <div className="space-y-6">
        <section className="card space-y-4 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="code">Code</label>
              <div className="flex gap-2">
                <input id="code" name="code" className="input font-mono uppercase tracking-wider" required value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))} maxLength={24} placeholder="DIWALI15" />
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setCode("GP" + Math.random().toString(36).slice(2, 8).toUpperCase())}>Generate</button>
              </div>
            </div>
            <div>
              <label className="label" htmlFor="description">Customer-facing text (optional)</label>
              <input id="description" name="description" className="input" defaultValue={c.description ?? ""} maxLength={160} placeholder={preview || "15% off this Diwali"} />
            </div>
          </div>
        </section>

        <section className="card space-y-4 p-6">
          <h2 className="font-display text-lg text-maroon">Discount</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="type">Type</label>
              <select id="type" name="type" className="input" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="PERCENT">Percentage (%)</option>
                <option value="FIXED">Fixed amount (₹)</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="value">{type === "PERCENT" ? "Percent off" : "Rupees off"}</label>
              <input id="value" name="value" type="number" min={1} max={type === "PERCENT" ? 90 : undefined} className="input" required value={value} onChange={(e) => setValue(e.target.value)} />
            </div>
            {type === "PERCENT" && (
              <div>
                <label className="label" htmlFor="maxDiscount">Max discount ₹ (optional)</label>
                <input id="maxDiscount" name="maxDiscount" type="number" min={1} className="input" value={cap} onChange={(e) => setCap(e.target.value)} />
              </div>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="minSubtotal">Minimum order ₹</label>
              <input id="minSubtotal" name="minSubtotal" type="number" min={0} className="input" value={min} onChange={(e) => setMin(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="categoryId">Applies to</label>
              <select id="categoryId" name="categoryId" className="input" defaultValue={c.categoryId ?? ""}>
                <option value="">Whole order</option>
                {categories.map((x) => <option key={x.id} value={x.id}>Only {x.name}</option>)}
              </select>
            </div>
          </div>
          {preview && <p className="rounded bg-sand/60 px-3 py-2 text-sm">Customers see: <strong>{preview}</strong></p>}
        </section>

        <section className="card space-y-4 p-6">
          <h2 className="font-display text-lg text-maroon">Schedule &amp; limits</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="startsAt">Starts (optional)</label><input id="startsAt" name="startsAt" type="datetime-local" className="input" defaultValue={toLocal(c.startsAt)} /></div>
            <div><label className="label" htmlFor="endsAt">Ends (optional)</label><input id="endsAt" name="endsAt" type="datetime-local" className="input" defaultValue={toLocal(c.endsAt)} /></div>
            <div><label className="label" htmlFor="usageLimit">Total uses (blank = unlimited)</label><input id="usageLimit" name="usageLimit" type="number" min={1} className="input" defaultValue={c.usageLimit ?? ""} /></div>
            <div><label className="label" htmlFor="perCustomerLimit">Uses per customer (blank = unlimited)</label><input id="perCustomerLimit" name="perCustomerLimit" type="number" min={1} className="input" defaultValue={c.id ? (c.perCustomerLimit ?? "") : 1} /></div>
          </div>
          {c.id && <p className="text-xs text-muted">Used {c.usedCount ?? 0} times so far.</p>}
        </section>
      </div>

      <div className="space-y-6">
        <section className="card space-y-4 p-6">
          <div className="flex items-center justify-between"><label htmlFor="active" className="text-sm font-medium">Active</label><input id="active" name="active" type="checkbox" defaultChecked={c.active ?? true} className="h-5 w-5 accent-maroon" /></div>
          <div className="flex items-center justify-between gap-4">
            <label htmlFor="showOnProduct" className="text-sm font-medium">Advertise on product pages &amp; checkout<span className="block text-xs font-normal text-muted">Leave off for private codes (influencers, apology codes).</span></label>
            <input id="showOnProduct" name="showOnProduct" type="checkbox" defaultChecked={c.showOnProduct ?? false} className="h-5 w-5 shrink-0 accent-maroon" />
          </div>
        </section>
        {state?.error && <p className="alert-error" role="alert">{state.error}</p>}
        {state?.ok && <p className="alert-ok">{state.ok}</p>}
        <div className="flex gap-3">
          <button className="btn btn-primary flex-1" disabled={pending}>{pending ? "Saving…" : "Save coupon"}</button>
          <Link href="/admin/coupons" className="btn btn-outline">Back</Link>
        </div>
      </div>
    </form>
  );
}
