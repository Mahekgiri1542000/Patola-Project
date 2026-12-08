"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { saveProduct, type AdminFormState } from "@/app/admin/actions";
import { WEAVES } from "@/lib/format";

type P = {
  id?: string; name?: string; slug?: string; sku?: string; description?: string; price?: number;
  compareAtPrice?: number | null; stock?: number; weave?: string | null; fabric?: string | null;
  color?: string | null; categoryId?: string; featured?: boolean; active?: boolean; images?: string[];
  type?: string; components?: Part[];
};
type Part = { productId: string; quantity: number };
export type Choice = { id: string; name: string; sku: string; price: number; stock: number; active: boolean };

const TYPES = [
  { value: "SIMPLE", label: "Single product", hint: "One piece with its own price and stock." },
  { value: "BUNDLE", label: "Bundle", hint: "Several products sold together at one price (e.g. saree + dupatta). Buying it takes each part from stock." },
  { value: "GROUPED", label: "Grouped product", hint: "One page showing several products; customers pick and buy each one separately." },
];

/** Picks the bundle's parts (with quantities) or the group's products. */
function PartsSection({ type, parts, setParts, choices }: { type: string; parts: Part[]; setParts: (p: Part[]) => void; choices: Choice[] }) {
  const [pick, setPick] = useState("");
  const byId = new Map(choices.map((c) => [c.id, c]));
  const worth = parts.reduce((n, x) => n + (byId.get(x.productId)?.price ?? 0) * x.quantity, 0);
  const sets = parts.length ? Math.min(...parts.map((x) => Math.floor((byId.get(x.productId)?.stock ?? 0) / x.quantity))) : 0;
  const bundle = type === "BUNDLE";
  return (
    <section className="card space-y-4 p-6">
      <div>
        <h2 className="font-display text-lg text-maroon">{bundle ? "What's in the bundle" : "Products in this group"}</h2>
        <p className="text-xs text-muted">{bundle ? "Each part keeps its own stock; the bundle can be sold while every part has enough." : "Shown on this product's page, each with its own price and Add to bag button."}</p>
      </div>
      {parts.length > 0 && (
        <ul className="divide-y divide-line rounded-lg border border-line">
          {parts.map((x, i) => {
            const c = byId.get(x.productId);
            return (
              <li key={x.productId} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                <span className="flex-1">
                  {c?.name ?? "Unknown product"} <span className="text-xs text-muted">{c?.sku} · ₹{c?.price.toLocaleString("en-IN")} · {c?.stock} in stock{c && !c.active ? " · hidden" : ""}</span>
                </span>
                {bundle && (
                  <label className="flex items-center gap-1 text-xs text-muted">
                    Qty
                    <input type="number" min={1} max={20} value={x.quantity} aria-label={`Quantity of ${c?.name}`} className="input w-16 py-1"
                      onChange={(e) => setParts(parts.map((y, j) => (j === i ? { ...y, quantity: Math.max(1, Math.min(20, Number(e.target.value) || 1)) } : y)))} />
                  </label>
                )}
                <button type="button" className="text-xs text-[#7d1b1b] underline" onClick={() => setParts(parts.filter((_, j) => j !== i))}>Remove</button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex gap-2">
        <label htmlFor="part-pick" className="sr-only">Add a product</label>
        <select id="part-pick" className="input flex-1" value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Add a product…</option>
          {choices.filter((c) => !parts.some((x) => x.productId === c.id)).map((c) => (
            <option key={c.id} value={c.id}>{c.name} ({c.sku}) · ₹{c.price.toLocaleString("en-IN")}{c.active ? "" : " · hidden"}</option>
          ))}
        </select>
        <button type="button" className="btn btn-outline btn-sm" disabled={!pick} onClick={() => { setParts([...parts, { productId: pick, quantity: 1 }]); setPick(""); }}>Add</button>
      </div>
      {bundle && parts.length > 0 && (
        <p className="text-xs text-muted">Bought separately: <b className="text-ink">₹{worth.toLocaleString("en-IN")}</b> · complete sets in stock now: <b className="text-ink">{Math.max(0, sets)}</b>. Set the bundle&apos;s price below; putting ₹{worth.toLocaleString("en-IN")} as MRP shows customers the saving.</p>
      )}
    </section>
  );
}

/**
 * MRP + discount % ⇄ selling price. Editing any one keeps the others in step.
 * The DB stores price (what the customer pays) and compareAtPrice (the struck-through MRP).
 */
function PricingSection({ price, compareAtPrice, stock, stockFromParts }: { price?: number; compareAtPrice?: number | null; stock?: number; stockFromParts?: boolean }) {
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
      {stockFromParts ? (
        <p className="text-xs text-muted">Stock: worked out from the parts ({stock ?? 0} complete sets now).</p>
      ) : (
        <div><label className="label" htmlFor="stock">Stock</label><input id="stock" name="stock" type="number" min={0} className="input" required defaultValue={stock ?? 0} /></div>
      )}
      <p className="text-xs text-muted">For order-wide offers use <a href="/admin/coupons" className="underline">Coupons</a>.</p>
    </section>
  );
}

export function ProductForm({ product, categories, choices, partOfSomething }: { product?: P; categories: { id: string; name: string }[]; choices: Choice[]; partOfSomething?: boolean }) {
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
  const [type, setType] = useState(p.type ?? "SIMPLE");
  const [parts, setParts] = useState<Part[]>(p.components ?? []);
  return (
    <form action={action} className="grid gap-6 lg:grid-cols-[1fr_320px]">
      {p.id && <input type="hidden" name="id" value={p.id} />}
      <input type="hidden" name="images" value={JSON.stringify(images)} />
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="components" value={JSON.stringify(type === "SIMPLE" ? [] : parts)} />

      <div className="space-y-6">
        <section className="card space-y-4 p-6">
          <div><label className="label" htmlFor="name">Product name</label><input id="name" name="name" className="input" required defaultValue={p.name} /></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="sku">SKU</label><input id="sku" name="sku" className="input" required defaultValue={p.sku} /></div>
            <div><label className="label" htmlFor="slug">URL slug (auto if blank)</label><input id="slug" name="slug" className="input" defaultValue={p.slug} pattern="[a-z0-9-]*" /></div>
          </div>
          <div><label className="label" htmlFor="description">Description</label><textarea id="description" name="description" rows={7} className="input" required defaultValue={p.description} /></div>
        </section>

        <section className="card space-y-3 p-6">
          <h2 className="font-display text-lg text-maroon">Product type</h2>
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Product type">
            {TYPES.map((x) => {
              const locked = partOfSomething && x.value !== "SIMPLE";
              return (
                <label key={x.value} className={`cursor-pointer rounded-lg border p-3 text-sm transition-colors ${type === x.value ? "border-maroon bg-marigold-soft/40" : "border-line hover:border-ink/40"} ${locked ? "cursor-not-allowed opacity-50" : ""}`}>
                  <span className="flex items-center gap-2 font-medium">
                    <input type="radio" name="typeChoice" value={x.value} checked={type === x.value} disabled={locked} onChange={() => setType(x.value)} className="accent-maroon" />
                    {x.label}
                  </span>
                  <span className="mt-1 block text-xs text-muted">{x.hint}</span>
                </label>
              );
            })}
          </div>
          {partOfSomething && <p className="text-xs text-muted">This product is inside a bundle or group, so it stays a single product.</p>}
        </section>

        {type !== "SIMPLE" && <PartsSection type={type} parts={parts} setParts={setParts} choices={choices} />}

        <section className="card space-y-4 p-6">
          <h2 className="font-display text-lg text-maroon">Images</h2>
          <p className="text-sm text-muted">Add at least three real photos, in this order: <b className="text-ink">1 · full drape</b> (the cover), <b className="text-ink">2 · weave close-up</b> (shown when shoppers hover the card), <b className="text-ink">3 · pallu</b>. More angles are welcome (up to 8).</p>
          {images.length < 3 && (
            <p className="rounded-lg bg-marigold-soft p-3 text-sm text-[#7a5300]">
              {images.length === 0 ? "No photos yet: the store shows a woven pattern instead." : `Only ${images.length} photo${images.length === 1 ? "" : "s"}: add ${["", "the weave close-up and the pallu", "the pallu"][images.length]}.`}
            </p>
          )}
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            {images.map((src, i) => (
              <div key={src} className="group relative aspect-[3/4] overflow-hidden rounded-lg bg-sand">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" className="h-full w-full object-cover" />
                {i < 3 && <span className="absolute left-1 top-1 rounded bg-ink/70 px-1.5 text-[11px] text-ivory">{["Cover · drape", "Weave", "Pallu"][i]}</span>}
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
        {type === "GROUPED" ? (
          <section className="card space-y-2 p-6 text-sm">
            <h2 className="font-display text-lg text-maroon">Price &amp; stock</h2>
            <p className="text-muted">A grouped product has no price of its own. The store shows “from” the cheapest product in it, and each product is bought at its own price.</p>
          </section>
        ) : (
          <PricingSection price={p.price} compareAtPrice={p.compareAtPrice} stock={p.stock} stockFromParts={type === "BUNDLE"} />
        )}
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
