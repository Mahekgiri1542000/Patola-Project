"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { saveContent, saveTranslations } from "../actions";

const GROUPS: Record<string, string> = {
  core: "Header, footer & homepage",
  shop: "Shop & filters",
  product: "Product page",
  checkout: "Bag & checkout",
  account: "Sign-in & account",
  orders: "Orders, tracking & returns",
  chat: "Chat assistant",
  notify: "Customer emails, SMS & verification code",
};

type Row = { key: string; group: string; en: string; builtin: string; saved: string | null };

function download(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

function SaveBar({ count, pending, msg, onSave, onReset }: { count: number; pending: boolean; msg: { error?: string; ok?: string }; onSave: () => void; onReset: () => void }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-6 flex flex-wrap items-center gap-4 border-t border-line bg-ivory/95 px-6 py-4 backdrop-blur md:-mx-10 md:px-10">
      <span className="text-sm">{count ? <><b>{count}</b> unsaved change{count === 1 ? "" : "s"}</> : <span className="text-muted">All changes saved</span>}</span>
      {msg.error && <span className="text-sm text-maroon" role="alert">{msg.error}</span>}
      {msg.ok && !count && <span className="text-sm text-teal">{msg.ok}</span>}
      <div className="ml-auto flex gap-3">
        <button type="button" className="btn btn-outline btn-sm" disabled={!count || pending} onClick={onReset}>Discard</button>
        <button type="button" className="btn btn-primary btn-sm" disabled={!count || pending} onClick={onSave}>{pending ? "Saving…" : "Save changes"}</button>
      </div>
    </div>
  );
}

export function StringEditor({ code, dir, rows, isBase }: { code: string; dir: "ltr" | "rtl"; rows: Row[]; isBase: boolean }) {
  const initial = useMemo(() => Object.fromEntries(rows.map((r) => [r.key, r.saved ?? r.builtin])), [rows]);
  const [base, setBase] = useState(initial);
  const [values, setValues] = useState(initial);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("all");
  const [missingOnly, setMissingOnly] = useState(false);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  const file = useRef<HTMLInputElement>(null);

  const dirty = rows.filter((r) => values[r.key] !== base[r.key]).map((r) => r.key);
  const missing = rows.filter((r) => !values[r.key]?.trim()).length;
  const q = query.trim().toLowerCase();
  const visible = rows.filter(
    (r) =>
      (group === "all" || r.group === group) &&
      (!missingOnly || !values[r.key]?.trim()) &&
      (!q || r.key.toLowerCase().includes(q) || r.en.toLowerCase().includes(q) || values[r.key]?.toLowerCase().includes(q)),
  );

  const save = () =>
    start(async () => {
      const res = await saveTranslations(code, Object.fromEntries(dirty.map((k) => [k, values[k]])));
      setMsg(res ?? {});
      if (!res?.error) setBase(values);
    });

  const importFile = async (f: File) => {
    try {
      const data = JSON.parse(await f.text());
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error();
      let used = 0;
      const unknown: string[] = [];
      const next = { ...values };
      for (const [k, v] of Object.entries(data)) {
        const val = typeof v === "string" ? v : v && typeof v === "object" && typeof (v as { value?: unknown }).value === "string" ? (v as { value: string }).value : null;
        if (!(k in next)) unknown.push(k);
        else if (val !== null && val.trim()) {
          next[k] = val;
          used++;
        }
      }
      setValues(next);
      setMsg({ ok: `Loaded ${used} strings from ${f.name}${unknown.length ? ` (ignored ${unknown.length} unknown keys)` : ""}. Review, then save.` });
    } catch {
      setMsg({ error: "That file isn't a valid translation file. Expected JSON like { \"nav.search\": \"…\" }." });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search key, English or translation…" className="input max-w-xs" aria-label="Search strings" />
        <select value={group} onChange={(e) => setGroup(e.target.value)} className="input max-w-[240px]" aria-label="Section">
          <option value="all">All sections ({rows.length})</option>
          {Object.entries(GROUPS).map(([g, label]) => (
            <option key={g} value={g}>{label} ({rows.filter((r) => r.group === g).length})</option>
          ))}
        </select>
        {!isBase && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={missingOnly} onChange={(e) => setMissingOnly(e.target.checked)} />
            Untranslated only ({missing})
          </label>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => download("english-template.json", Object.fromEntries(rows.map((r) => [r.key, r.en])))}>
            English template
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => download(`${code}.json`, values)}>Download {code}.json</button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => file.current?.click()}>Upload file</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0]).finally(() => (e.target.value = ""))} />
        </div>
      </div>
      <p className="text-xs text-muted">
        {isBase
          ? "Change the English wording used across the store. Clear a box to go back to the original text."
          : "Clear a box to fall back to English. Keep anything in {curly braces} exactly as it is: the store fills in a value there. To translate offline, download the English template, translate the values, and upload it here."}
      </p>

      <div className="divide-y divide-line border border-line bg-paper">
        {visible.length === 0 && <p className="p-6 text-sm text-muted">Nothing matches.</p>}
        {visible.map((r) => {
          const changed = values[r.key] !== base[r.key];
          const empty = !values[r.key]?.trim();
          const holes = r.en.match(/\{\w+\}/g) ?? [];
          const broken = !empty && holes.some((h) => !values[r.key].includes(h));
          return (
            <div key={r.key} className={`grid gap-3 px-4 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] ${changed ? "bg-marigold/10" : ""}`}>
              <div className="min-w-0">
                <p className="font-mono text-[10.5px] text-muted">{r.key}</p>
                <p className="mt-1 text-sm whitespace-pre-line">{r.en}</p>
              </div>
              <div>
                <textarea
                  value={values[r.key] ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, [r.key]: e.target.value }))}
                  rows={Math.min(8, Math.max(1, Math.ceil(r.en.length / 60)))}
                  dir={dir}
                  lang={code}
                  aria-label={`${r.key} in ${code}`}
                  placeholder={isBase ? r.en : "Not translated: shows in English"}
                  className={`input w-full resize-y text-sm ${empty && !isBase ? "border-dashed" : ""} ${broken ? "!border-maroon" : ""}`}
                />
                {broken && <p className="mt-1 text-[11px] text-maroon">Keep {holes.filter((h) => !values[r.key].includes(h)).join(", ")} in the text.</p>}
              </div>
            </div>
          );
        })}
      </div>

      <SaveBar count={dirty.length} pending={pending} msg={msg} onSave={save} onReset={() => { setValues(base); setMsg({}); }} />
    </div>
  );
}

type Item = { entity: "product" | "category" | "coupon"; id: string; title: string; note: string; fields: { field: string; en: string; value: string }[] };

const FIELD_LABEL: Record<string, string> = { name: "Name", description: "Description", fabric: "Fabric", color: "Colour" };

export function ContentEditor({ code, dir, items }: { code: string; dir: "ltr" | "rtl"; items: Item[] }) {
  const k = (i: Item, f: string) => `${i.entity}:${i.id}:${f}`;
  const initial = useMemo(() => Object.fromEntries(items.flatMap((i) => i.fields.map((f) => [k(i, f.field), f.value]))), [items]);
  const [base, setBase] = useState(initial);
  const [values, setValues] = useState(initial);
  const [query, setQuery] = useState("");
  const [missingOnly, setMissingOnly] = useState(false);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});

  const dirty = Object.keys(values).filter((x) => values[x] !== base[x]);
  const q = query.trim().toLowerCase();
  const visible = items.filter(
    (i) =>
      (!q || i.title.toLowerCase().includes(q) || i.fields.some((f) => values[k(i, f.field)].toLowerCase().includes(q))) &&
      (!missingOnly || i.fields.some((f) => !values[k(i, f.field)].trim())),
  );
  const missing = items.filter((i) => i.fields.some((f) => !values[k(i, f.field)].trim())).length;

  const save = () =>
    start(async () => {
      const rows = dirty.map((x) => {
        const [entity, entityId, field] = x.split(":");
        return { entity, entityId, field, value: values[x] };
      });
      const res = await saveContent(code, rows);
      setMsg(res ?? {});
      if (!res?.error) setBase(values);
    });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search products, categories, coupons…" className="input max-w-xs" aria-label="Search" />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={missingOnly} onChange={(e) => setMissingOnly(e.target.checked)} />
          Not fully translated ({missing})
        </label>
        <p className="text-xs text-muted">Leave a box empty to show the English text.</p>
      </div>
      <div className="space-y-3">
        {visible.map((i) => (
          <div key={`${i.entity}:${i.id}`} className={`border border-line bg-paper p-4 ${i.fields.some((f) => dirty.includes(k(i, f.field))) ? "ring-1 ring-marigold" : ""}`}>
            <p className="text-[10.5px] tracking-[0.12em] text-muted uppercase">{i.note}</p>
            <p className="mb-3 font-medium">{i.title}</p>
            <div className="space-y-3">
              {i.fields.map((f) => {
                const long = f.field === "description";
                const props = {
                  value: values[k(i, f.field)],
                  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValues((v) => ({ ...v, [k(i, f.field)]: e.target.value })),
                  dir,
                  lang: code,
                  placeholder: f.en,
                  "aria-label": `${i.title}: ${FIELD_LABEL[f.field]} in ${code}`,
                };
                return (
                  <div key={f.field} className="grid gap-2 md:grid-cols-[110px_minmax(0,1fr)_minmax(0,1fr)] md:gap-4">
                    <span className="label pt-2">{FIELD_LABEL[f.field]}</span>
                    <p className={`text-sm text-muted ${long ? "line-clamp-5 whitespace-pre-line" : "pt-2"}`}>{f.en}</p>
                    {long ? <textarea {...props} rows={4} className="input w-full resize-y text-sm" /> : <input {...props} className="input w-full" />}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <SaveBar count={dirty.length} pending={pending} msg={msg} onSave={save} onReset={() => { setValues(base); setMsg({}); }} />
    </div>
  );
}
