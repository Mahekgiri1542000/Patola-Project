"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { saveProduct, type AdminFormState } from "@/app/admin/actions";
import { WEAVES } from "@/lib/format";

type P = {
  id?: string; name?: string; slug?: string; sku?: string; description?: string; price?: number;
  compareAtPrice?: number | null; stock?: number; weave?: string | null; fabric?: string | null;
  color?: string | null; categoryId?: string; featured?: boolean; active?: boolean; images?: string[];
};

/**
 * MRP + discount % ⇄ selling price. Editing any one keeps the others in step.
 * The DB stores price (what the customer pays) and compareAtPrice (the struck-through MRP).
 */
function PricingSection({ price, compareAtPrice, stock }: { price?: number; compareAtPrice?: number | null; stock?: number }) {
  const [mrp, setMrp] = useState(compareAtPrice ? String(compareAtPrice) : "");
  const [sell, setSell] = useState(price ? String(price) : "");
  const pctOf = (m: string, s: string) => (Number(m) > Number(s) && Number(s) > 0 ? String(Math.round(((Number(m) - Number(s)) / Number(m)) * 100)) : "");
  const [pct, setPct] = useState(pctOf(mrp, sell));
  const saving = Number(mrp) > Number(sell) && Number(sell) > 0 ? Number(mrp) - Number(sell) : 0;

  return (
    <section className="card space-y-4 p-6">
      <h2 className="font-display text-lg text-maroon">Price &amp; discount</h2>
      <div>
        <label className="label" htmlFor="compareAtPrice">MRP ₹ (optional, shown struck through)</label>
        <input id="compareAtPrice" name="compareAtPrice" type="number" min={0} className="input" value={mrp}
          onChange={(e) => {
            setMrp(e.target.value);
            if (pct && Number(e.target.value) > 0) setSell(String(Math.round(Number(e.target.value) * (1 - Number(pct) / 100))));
            else setPct(pctOf(e.target.value, sell));
          }} />
      </div>
      <div>
        <label className="label" htmlFor="discountPct">Discount %</label>
        <div className="flex flex-wrap gap-2">
          <input id="discountPct" type="number" min={0} max={90} className="input w-24" value={pct} disabled={!Number(mrp)} placeholder={Number(mrp) ? "0" : "set MRP"}
            onChange={(e) => {
              const v = Math.min(90, Math.max(0, Number(e.target.value)));
              setPct(e.target.value === "" ? "" : String(v));
              if (Number(mrp) > 0) setSell(String(Math.round(Number(mrp) * (1 - v / 100))));
            }} />
          {[10, 15, 20, 25].map((n) => (
            <button key={n} type="button" className="btn btn-outline btn-sm" disabled={!Number(mrp)}
              onClick={() => { setPct(String(n)); setSell(String(Math.round(Number(mrp) * (1 - n / 100)))); }}>
              {n}%
            </button>
          ))}
        </div>
      </div>
      <div>
        <label className="label" htmlFor="price">Selling price ₹</label>
        <input id="price" name="price" type="number" min={1} className="input" required value={sell}
          onChange={(e) => { setSell(e.target.value); setPct(pctOf(mrp, e.target.value)); }} />
        {saving > 0 && <p className="mt-1 text-xs text-teal">Customers save ₹{saving.toLocaleString("en-IN")} ({pct}% off). A sale badge shows in the store.</p>}
        {Number(mrp) > 0 && Number(sell) >= Number(mrp) && <p className="mt-1 text-xs text-muted">Selling price is not below MRP, so no discount is shown.</p>}
      </div>
      <div><label className="label" htmlFor="stock">Stock</label><input id="stock" name="stock" type="number" min={0} className="input" required defaultValue={stock ?? 0} /></div>
      <p className="text-xs text-muted">For order-wide offers use <a href="/admin/coupons" className="underline">Coupons</a>.</p>
    </section>
  );
}

export function ProductForm({ product, categories }: { product?: P; categories: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(saveProduct, undefined);
  const [images, setImages] = useState<string[]>(product?.images ?? []);
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState<string>();
  const [urlInput, setUrlInput] = useState("");

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    setUploadErr(undefined);
    for (const f of Array.from(files).slice(0, 8 - images.length)) {
      const fd = new FormData();
      fd.append("file", f);
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.url) setImages((prev) => [...prev, json.url]);
      else setUploadErr(json.error ?? "Upload failed");
    }
    setUploading(false);
  }

  const p = product ?? {};
  return (
    <form action={action} className="grid gap-6 lg:grid-cols-[1fr_320px]">
      {p.id && <input type="hidden" name="id" value={p.id} />}
      <input type="hidden" name="images" value={JSON.stringify(images)} />

      <div className="space-y-6">
        <section className="card space-y-4 p-6">
          <div><label className="label" htmlFor="name">Product name</label><input id="name" name="name" className="input" required defaultValue={p.name} /></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="sku">SKU</label><input id="sku" name="sku" className="input" required defaultValue={p.sku} /></div>
            <div><label className="label" htmlFor="slug">URL slug (auto if blank)</label><input id="slug" name="slug" className="input" defaultValue={p.slug} pattern="[a-z0-9-]*" /></div>
          </div>
          <div><label className="label" htmlFor="description">Description</label><textarea id="description" name="description" rows={7} className="input" required defaultValue={p.description} /></div>
        </section>

        <section className="card space-y-4 p-6">
          <h2 className="font-display text-lg text-maroon">Images</h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            {images.map((src, i) => (
              <div key={src} className="group relative aspect-[3/4] overflow-hidden rounded-lg bg-sand">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" className="h-full w-full object-cover" />
                {i === 0 && <span className="absolute left-1 top-1 rounded bg-ink/70 px-1.5 text-[10px] text-ivory">Cover</span>}
                <div className="absolute inset-x-0 bottom-0 flex justify-between bg-ink/60 p-1 text-[11px] text-ivory opacity-0 group-hover:opacity-100">
                  <button type="button" onClick={() => setImages((a) => [a[i], ...a.filter((_, j) => j !== i)])}>Make cover</button>
                  <button type="button" onClick={() => setImages((a) => a.filter((_, j) => j !== i))}>Remove</button>
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="btn btn-outline btn-sm">
              {uploading ? "Uploading…" : "Upload images"}
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => upload(e.target.files)} disabled={uploading || images.length >= 8} />
            </label>
            <input value={urlInput} onChange={(e) => setUrlInput(e.target.value)} placeholder="…or paste an https:// image URL" className="input flex-1" />
            <button type="button" className="btn btn-outline btn-sm" onClick={() => { if (/^https:\/\//.test(urlInput)) { setImages((a) => [...a, urlInput]); setUrlInput(""); } }}>Add</button>
          </div>
          <p className="text-xs text-muted">JPG, PNG or WebP, up to 5 MB each, max 8. Without images a woven pattern is shown.</p>
          {uploadErr && <p className="alert-error">{uploadErr}</p>}
        </section>
      </div>

      <div className="space-y-6">
        <section className="card space-y-4 p-6">
          <div className="flex items-center justify-between"><label htmlFor="active" className="text-sm font-medium">Visible in store</label><input id="active" name="active" type="checkbox" defaultChecked={p.active ?? true} className="h-5 w-5 accent-maroon" /></div>
          <div className="flex items-center justify-between"><label htmlFor="featured" className="text-sm font-medium">Featured on homepage</label><input id="featured" name="featured" type="checkbox" defaultChecked={p.featured} className="h-5 w-5 accent-maroon" /></div>
        </section>
        <PricingSection price={p.price} compareAtPrice={p.compareAtPrice} stock={p.stock} />
        <section className="card space-y-4 p-6">
          <div>
            <label className="label" htmlFor="categoryId">Category</label>
            <select id="categoryId" name="categoryId" className="input" required defaultValue={p.categoryId ?? ""}>
              <option value="" disabled>Choose…</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="weave">Weave</label>
            <select id="weave" name="weave" className="input" defaultValue={p.weave ?? ""}>
              <option value="">—</option>
              {WEAVES.map((w) => <option key={w}>{w}</option>)}
            </select>
          </div>
          <div><label className="label" htmlFor="fabric">Fabric</label><input id="fabric" name="fabric" className="input" defaultValue={p.fabric ?? ""} placeholder="Pure silk" /></div>
          <div><label className="label" htmlFor="color">Colour</label><input id="color" name="color" className="input" defaultValue={p.color ?? ""} placeholder="Maroon & gold" /></div>
        </section>
        {state?.error && <p className="alert-error" role="alert">{state.error}</p>}
        <div className="flex gap-3">
          <button className="btn btn-primary flex-1" disabled={pending || uploading}>{pending ? "Saving…" : "Save product"}</button>
          <Link href="/admin/products" className="btn btn-outline">Cancel</Link>
        </div>
      </div>
    </form>
  );
}
