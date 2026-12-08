"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { usePrefs } from "@/components/prefs/PrefsProvider";
import { getLenis } from "@/components/motion/MotionRoot";
import {
  COLOR_FAMILIES,
  PRICE_PRESETS,
  SORT_OPTIONS,
  activeCount,
  toQuery,
  type FacetCounts,
  type Filters,
  type SortKey,
} from "@/lib/catalog";

type Option = { value: string; label: string };
type Props = {
  filters: Filters;
  counts: FacetCounts;
  total: number;
  bounds: { min: number; max: number };
  categories: Option[];
  weaves: Option[];
  fabrics: Option[];
  empty: boolean;
  children: React.ReactNode;
};

const ico = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

/* ------------------------------------------------------------------ */
/* Sections                                                            */
/* ------------------------------------------------------------------ */

function Section({ title, badge, children, open = true }: { title: string; badge?: number; children: React.ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group/s border-b border-ink/10 py-5">
      <summary className="flex cursor-pointer list-none items-center justify-between font-mono text-[13px] tracking-[0.16em] uppercase [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2">
          {title}
          {!!badge && <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-maroon px-1 text-[12px] tracking-normal text-ivory">{badge}</span>}
        </span>
        <svg {...ico} className="transition-transform duration-300 group-open/s:rotate-180"><path d="m6 9 6 6 6-6" /></svg>
      </summary>
      <div className="pt-4">{children}</div>
    </details>
  );
}

function CheckList({ options, selected, counts, onToggle }: { options: Option[]; selected: string[]; counts: Record<string, number>; onToggle: (v: string) => void }) {
  return (
    <ul className="space-y-0.5">
      {options.map((o) => {
        const on = selected.includes(o.value);
        const n = counts[o.value] ?? 0;
        const disabled = !on && n === 0;
        return (
          <li key={o.value}>
            <label className={`group flex cursor-pointer items-center gap-3 py-1.5 text-[14px] transition-colors ${disabled ? "cursor-not-allowed text-muted/50" : on ? "text-ink" : "text-ink/75 hover:text-ink"}`}>
              <input type="checkbox" className="peer sr-only" checked={on} disabled={disabled} onChange={() => onToggle(o.value)} />
              <span className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-marigold ${on ? "border-maroon bg-maroon text-ivory" : "border-ink/25 group-hover:border-ink/60"}`} aria-hidden>
                {on && <svg {...ico} width={11} height={11} strokeWidth={2.4}><path d="m5 12 5 5 9-10" /></svg>}
              </span>
              <span className="flex-1">{o.label}</span>
              <span className="font-mono text-[13px] text-muted tabular-nums">{n}</span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}

function Toggle({ label, hint, checked, count, onChange }: { label: string; hint?: string; checked: boolean; count: number; onChange: (v: boolean) => void }) {
  const disabled = !checked && count === 0;
  return (
    <label className={`flex cursor-pointer items-center justify-between gap-4 py-1.5 ${disabled ? "cursor-not-allowed opacity-50" : ""}`}>
      <span>
        <span className="block text-[14px]">{label} <span className="font-mono text-[13px] text-muted">({count})</span></span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="relative h-5 w-9 shrink-0 rounded-full bg-ink/15 transition-colors peer-checked:bg-maroon peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-marigold after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-4" aria-hidden />
    </label>
  );
}

/** Two-handle price slider with tick marks. Commits on release so the URL isn't hammered while dragging. */
function PriceRange({ bounds, min, max, onCommit }: { bounds: { min: number; max: number }; min?: number; max?: number; onCommit: (min?: number, max?: number) => void }) {
  const { t, money } = usePrefs();
  const [lo, setLo] = useState(min ?? bounds.min);
  const [hi, setHi] = useState(max ?? bounds.max);
  useEffect(() => {
    setLo(min ?? bounds.min);
    setHi(max ?? bounds.max);
  }, [min, max, bounds.min, bounds.max]);

  // Square-root scale: most handloom prices sit in the lower range, so give that part of the track more room.
  const span = Math.max(1, bounds.max - bounds.min);
  const step = span > 100_000 ? 1000 : 500;
  const STEPS = 1000;
  const toPos = (v: number) => Math.round(Math.sqrt(Math.max(0, v - bounds.min) / span) * STEPS);
  const fromPos = (p: number) => Math.min(bounds.max, bounds.min + Math.round(((p / STEPS) ** 2 * span) / step) * step);
  const pct = (v: number) => (toPos(v) / STEPS) * 100;
  // Apply shortly after the last change (drag, touch or keyboard), not on every pixel of a drag.
  useEffect(() => {
    const nextMin = lo <= bounds.min ? undefined : lo;
    const nextMax = hi >= bounds.max ? undefined : hi;
    if (nextMin === min && nextMax === max) return;
    const id = setTimeout(() => onCommit(nextMin, nextMax), 450);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lo, hi]);
  const thumb =
    "pointer-events-none absolute inset-x-0 top-1/2 h-0 w-full -translate-y-1/2 appearance-none bg-transparent outline-none [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:cursor-grab [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-ink [&::-moz-range-thumb]:bg-ivory [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-ink [&::-webkit-slider-thumb]:bg-ivory [&::-webkit-slider-thumb]:shadow-[0_2px_6px_rgb(0_0_0/0.15)] focus-visible:[&::-webkit-slider-thumb]:outline focus-visible:[&::-webkit-slider-thumb]:outline-2 focus-visible:[&::-webkit-slider-thumb]:outline-marigold";

  const presetOn = (p: (typeof PRICE_PRESETS)[number]) => (min ?? undefined) === p.min && (max ?? undefined) === p.max;

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[13px] tracking-[0.1em] text-muted uppercase">{t("shop.min")}</p>
          <p className="font-display text-2xl leading-none tabular-nums">{money(lo)}</p>
        </div>
        <span className="mb-2 h-px flex-1 bg-ink/15" aria-hidden />
        <div className="text-right">
          <p className="font-mono text-[13px] tracking-[0.1em] text-muted uppercase">{t("shop.max")}</p>
          <p className="font-display text-2xl leading-none tabular-nums">{money(hi)}{hi >= bounds.max && "+"}</p>
        </div>
      </div>

      <div className="relative h-8">
        {/* tick marks */}
        <div className="absolute inset-x-2.5 top-1/2 flex -translate-y-1/2 justify-between" aria-hidden>
          {Array.from({ length: 21 }, (_, i) => (
            <span key={i} className={`w-px bg-ink/25 ${i % 5 === 0 ? "h-3" : "h-1.5"}`} />
          ))}
        </div>
        <div className="absolute inset-x-2.5 top-1/2 h-px -translate-y-1/2 bg-ink/20" aria-hidden />
        <div className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-maroon" style={{ left: `calc(10px + (100% - 20px) * ${pct(lo) / 100})`, right: `calc(10px + (100% - 20px) * ${(100 - pct(hi)) / 100})` }} aria-hidden />
        <input type="range" aria-label={t("shop.minPrice")} aria-valuetext={money(lo)} min={0} max={STEPS} value={toPos(lo)} onChange={(e) => setLo(Math.min(fromPos(Number(e.target.value)), hi - step))} className={thumb} />
        <input type="range" aria-label={t("shop.maxPrice")} aria-valuetext={money(hi)} min={0} max={STEPS} value={toPos(hi)} onChange={(e) => setHi(Math.max(fromPos(Number(e.target.value)), lo + step))} className={thumb} />
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {PRICE_PRESETS.map((p) => {
          const on = presetOn(p);
          return (
            <button
              key={p.key}
              type="button"
              aria-pressed={on}
              onClick={() => (on ? onCommit(undefined, undefined) : onCommit(p.min, p.max))}
              className={`border px-2 py-2 font-mono text-[13px] tracking-[0.08em] transition-colors ${on ? "border-ink bg-ink text-ivory" : "border-ink/15 text-ink/70 hover:border-ink/50 hover:text-ink"}`}
            >
              {p.min === undefined && p.max !== undefined
                ? t("price.underAmt", { amount: money(p.max) })
                : p.max === undefined && p.min !== undefined
                  ? t("shop.price.plus", { amount: money(p.min) })
                  : p.min !== undefined && p.max !== undefined
                    ? t("shop.price.range", { min: money(p.min), max: money(p.max) })
                    : p.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Swatches({ selected, counts, onToggle }: { selected: string[]; counts: Record<string, number>; onToggle: (v: string) => void }) {
  const { t } = usePrefs();
  return (
    <ul className="grid grid-cols-5 gap-x-2 gap-y-4">
      {COLOR_FAMILIES.map((c) => {
        const on = selected.includes(c.key);
        const n = counts[c.key] ?? 0;
        const disabled = !on && n === 0;
        const name = t(`shop.color.${c.key}`, c.label);
        return (
          <li key={c.key}>
            <button
              type="button"
              disabled={disabled}
              aria-pressed={on}
              title={`${name} (${n})`}
              onClick={() => onToggle(c.key)}
              className={`group flex w-full flex-col items-center gap-1.5 ${disabled ? "cursor-not-allowed opacity-30" : ""}`}
            >
              <span className={`grid h-8 w-8 place-items-center rounded-full ring-offset-2 ring-offset-ivory transition-shadow ${on ? "ring-2 ring-maroon" : "ring-1 ring-ink/15 group-hover:ring-ink/50"}`}>
                <span className="h-6 w-6 rounded-full border border-black/10" style={{ background: c.hex }} />
              </span>
              <span className="text-center text-[13px] leading-tight text-ink/70">{t(`shop.colorShort.${c.key}`, name)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Shell                                                               */
/* ------------------------------------------------------------------ */

const DENSITY = { 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4" } as const;

export function ShopFilters({ filters: f, counts, total, bounds, categories, weaves, fabrics, empty, children }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const [drawer, setDrawer] = useState(false);
  const [cols, setCols] = useState<2 | 3 | 4>(3);
  const n = activeCount(f);

  useEffect(() => {
    const saved = Number(localStorage.getItem("gp_grid"));
    if (saved === 2 || saved === 3 || saved === 4) setCols(saved);
  }, []);

  useEffect(() => {
    const lenis = getLenis();
    if (drawer) {
      lenis?.stop();
      document.body.style.overflow = "hidden";
    } else {
      lenis?.start();
      document.body.style.overflow = "";
    }
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [drawer]);

  const go = (patch: Partial<Filters>) =>
    start(() => {
      const qs = toQuery({ ...f, ...patch });
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    });
  const toggle = (key: "category" | "weave" | "fabric" | "color", v: string) =>
    go({ [key]: f[key].includes(v) ? f[key].filter((x) => x !== v) : [...f[key], v] });
  const clearAll = () => go({ category: [], weave: [], fabric: [], color: [], min: undefined, max: undefined, stock: false, sale: false });

  const { t, money } = usePrefs();
  const label = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of [...categories, ...weaves, ...fabrics]) m.set(o.value, o.label);
    for (const c of COLOR_FAMILIES) m.set(`color:${c.key}`, t(`shop.color.${c.key}`, c.label));
    return m;
  }, [categories, weaves, fabrics, t]);

  // Removable chips for everything that's active
  const chips: { key: string; text: string; remove: () => void }[] = [
    ...f.category.map((v) => ({ key: `c-${v}`, text: label.get(v) ?? v, remove: () => toggle("category", v) })),
    ...f.weave.map((v) => ({ key: `w-${v}`, text: label.get(v) ?? v, remove: () => toggle("weave", v) })),
    ...f.fabric.map((v) => ({ key: `f-${v}`, text: label.get(v) ?? v, remove: () => toggle("fabric", v) })),
    ...f.color.map((v) => ({ key: `k-${v}`, text: label.get(`color:${v}`) ?? v, remove: () => toggle("color", v) })),
    ...(f.min !== undefined || f.max !== undefined
      ? [{ key: "price", text: `${money(f.min ?? bounds.min)} – ${f.max !== undefined ? money(f.max) : `${money(bounds.max)}+`}`, remove: () => go({ min: undefined, max: undefined }) }]
      : []),
    ...(f.stock ? [{ key: "stock", text: t("shop.inStock"), remove: () => go({ stock: false }) }] : []),
    ...(f.sale ? [{ key: "sale", text: t("shop.onSale"), remove: () => go({ sale: false }) }] : []),
  ];

  // Split around {n} so the number keeps its emphasis in every language's word order.
  const [showBefore, showAfter = ""] = t(total === 1 ? "shop.showing.one" : "shop.showing.many").split("{n}");

  const panel = (
    <>
      <div className="flex items-center justify-between border-b border-ink pb-5">
        <h2 className="font-display text-3xl">{t("shop.refine")}</h2>
        {n > 0 ? (
          <button type="button" onClick={clearAll} className="rounded-full bg-ink px-3 py-1 font-mono text-[13px] tracking-[0.12em] text-ivory uppercase hover:bg-maroon">
            {t("shop.clearN", { n })}
          </button>
        ) : (
          <span className="rounded-full border border-ink/20 px-3 py-1 font-mono text-[13px] tracking-[0.12em] text-muted uppercase">{t("shop.all")}</span>
        )}
      </div>

      <Section title={t("shop.sec.price")} badge={f.min !== undefined || f.max !== undefined ? 1 : 0}>
        <PriceRange bounds={bounds} min={f.min} max={f.max} onCommit={(min, max) => go({ min, max })} />
      </Section>
      <Section title={t("shop.sec.collection")} badge={f.category.length}>
        <CheckList options={categories} selected={f.category} counts={counts.category} onToggle={(v) => toggle("category", v)} />
      </Section>
      <Section title={t("shop.sec.weave")} badge={f.weave.length}>
        <CheckList options={weaves} selected={f.weave} counts={counts.weave} onToggle={(v) => toggle("weave", v)} />
      </Section>
      <Section title={t("shop.sec.colour")} badge={f.color.length}>
        <Swatches selected={f.color} counts={counts.color} onToggle={(v) => toggle("color", v)} />
      </Section>
      <Section title={t("shop.sec.fabric")} badge={f.fabric.length} open={f.fabric.length > 0}>
        <CheckList options={fabrics} selected={f.fabric} counts={counts.fabric} onToggle={(v) => toggle("fabric", v)} />
      </Section>
      <Section title={t("shop.sec.avail")} badge={(f.stock ? 1 : 0) + (f.sale ? 1 : 0)}>
        <div className="space-y-2">
          <Toggle label={t("shop.inStockOnly")} hint={t("shop.inStockHint")} checked={f.stock} count={counts.stock} onChange={(v) => go({ stock: v })} />
          <Toggle label={t("shop.onSale")} hint={t("shop.onSaleHint")} checked={f.sale} count={counts.sale} onChange={(v) => go({ sale: v })} />
        </div>
      </Section>

      {n > 0 && (
        <button type="button" onClick={clearAll} className="mt-6 flex items-center gap-2 font-mono text-[13px] tracking-[0.14em] text-muted uppercase hover:text-maroon">
          <span aria-hidden>×</span> {t("shop.clearAll")}
        </button>
      )}
    </>
  );

  return (
    <div className="grid gap-12 lg:grid-cols-[300px_1fr] lg:gap-14">
      {/* Desktop sidebar */}
      <aside aria-label={t("shop.filters")} className="hidden lg:sticky lg:top-28 lg:block lg:max-h-[calc(100vh-8rem)] lg:self-start lg:overflow-y-auto lg:pr-3 [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin]" data-lenis-prevent>
        {panel}
      </aside>

      <div>
        {/* Toolbar */}
        <div className="sticky top-[76px] z-20 -mx-5 mb-6 border-b border-ink/10 bg-ivory/95 px-5 py-3 backdrop-blur md:static md:mx-0 md:bg-transparent md:px-0 md:backdrop-blur-none">
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => setDrawer(true)} className="flex items-center gap-2 border border-ink/20 px-4 py-2.5 text-[13px] lg:hidden" aria-expanded={drawer} aria-controls="filter-drawer">
              <svg {...ico}><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg>
              {t("shop.filters")}{n > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-maroon px-1 font-mono text-[13px] text-ivory">{n}</span>}
            </button>
            <p className="text-sm text-muted" aria-live="polite">
              {showBefore}<strong className="font-medium text-ink">{total}</strong>{showAfter}
            </p>

            <div className="ml-auto flex items-center gap-4">
              <div className="hidden items-center gap-1 lg:flex" role="group" aria-label={t("shop.gridDensity")}>
                {([2, 3, 4] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={cols === c}
                    title={t("shop.perRow", { n: c })}
                    onClick={() => {
                      setCols(c);
                      localStorage.setItem("gp_grid", String(c));
                    }}
                    className={`grid h-8 w-8 place-items-center transition-colors ${cols === c ? "text-ink" : "text-ink/30 hover:text-ink/70"}`}
                  >
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
                      {Array.from({ length: c }, (_, i) => <rect key={i} x={i * (16 / c) + 0.5} y="1" width={16 / c - 1.5} height="14" rx="0.5" />)}
                    </svg>
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2">
                <span className="font-mono text-[13px] tracking-[0.16em] text-muted uppercase">{t("shop.sort")}</span>
                <span className="relative">
                  <select
                    value={f.sort}
                    onChange={(e) => go({ sort: e.target.value as SortKey })}
                    className="cursor-pointer appearance-none bg-transparent py-1.5 pl-1 pr-6 font-mono text-[13px] tracking-[0.1em] uppercase outline-none focus-visible:outline-2 focus-visible:outline-marigold"
                  >
                    {SORT_OPTIONS.map(([k, l]) => <option key={k} value={k}>{t(`shop.sort.${k}`, l)}</option>)}
                  </select>
                  <svg {...ico} width={14} height={14} className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2"><path d="m6 9 6 6 6-6" /></svg>
                </span>
              </label>
            </div>
          </div>

          {chips.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label={t("shop.activeFilters")}>
              {chips.map((c) => (
                <li key={c.key}>
                  <button type="button" onClick={c.remove} className="group flex items-center gap-2 rounded-full border border-ink/15 bg-paper py-1 pl-3 pr-2 text-xs transition-colors hover:border-maroon" aria-label={t("shop.removeFilter", { name: c.text })}>
                    {c.text}
                    <span className="grid h-4 w-4 place-items-center rounded-full bg-ink/10 text-[13px] group-hover:bg-maroon group-hover:text-ivory" aria-hidden>×</span>
                  </button>
                </li>
              ))}
              <li><button type="button" onClick={clearAll} className="px-2 py-1 font-mono text-[13px] tracking-[0.14em] text-maroon uppercase link-line">{t("shop.clearAll")}</button></li>
            </ul>
          )}
        </div>

        {/* Results */}
        <div className={`transition-opacity duration-300 ${pending ? "pointer-events-none opacity-40" : ""}`} aria-busy={pending}>
          {empty ? (
            <div className="border border-dashed border-ink/20 px-6 py-24 text-center">
              <p className="font-display text-4xl">{t("shop.empty1")} <span className="italic">{t("shop.empty2")}</span></p>
              <p className="mt-3 text-muted">{t("shop.emptyHint")}</p>
              <button type="button" onClick={clearAll} className="btn btn-outline mt-8">{t("shop.clearFilters")}</button>
            </div>
          ) : (
            <div className={`grid grid-cols-2 gap-x-5 gap-y-14 ${DENSITY[cols]}`}>{children}</div>
          )}
        </div>
      </div>

      {/* Phone / tablet drawer */}
      <div className={`fixed inset-0 z-[60] lg:hidden ${drawer ? "" : "pointer-events-none"}`} aria-hidden={!drawer}>
        <div className={`absolute inset-0 bg-ink/40 transition-opacity duration-300 ${drawer ? "opacity-100" : "opacity-0"}`} onClick={() => setDrawer(false)} />
        <div
          id="filter-drawer"
          role="dialog"
          aria-modal="true"
          aria-label={t("shop.filters")}
          className={`absolute inset-y-0 left-0 flex w-[min(380px,90vw)] flex-col bg-ivory shadow-2xl transition-transform duration-500 ease-[var(--ease-out-expo)] ${drawer ? "translate-x-0" : "-translate-x-full"}`}
        >
          <div className="flex-1 overflow-y-auto px-6 pt-6" data-lenis-prevent>
            <button type="button" onClick={() => setDrawer(false)} className="mb-4 ml-auto flex h-9 w-9 items-center justify-center" aria-label={t("shop.closeFilters")}>
              <svg {...ico} width={20} height={20}><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
            {drawer && panel}
          </div>
          <div className="border-t border-ink/10 p-4">
            <button type="button" onClick={() => setDrawer(false)} className="btn btn-primary w-full">
              {pending ? t("shop.updating") : t(total === 1 ? "shop.show.one" : "shop.show.many", { n: total })}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
