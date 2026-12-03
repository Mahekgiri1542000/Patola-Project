/**
 * Shop filtering: URL <-> filter state, colour families, and faceted counts.
 * Pure functions, safe on server and client.
 */

export type SortKey = "featured" | "new" | "price-asc" | "price-desc" | "discount";
export const SORT_OPTIONS: [SortKey, string][] = [
  ["featured", "Featured"],
  ["new", "Newest"],
  ["price-asc", "Price: low to high"],
  ["price-desc", "Price: high to low"],
  ["discount", "Biggest saving"],
];

export type Filters = {
  category: string[];
  weave: string[];
  fabric: string[];
  color: string[];
  min?: number;
  max?: number;
  stock: boolean; // in stock only
  sale: boolean; // discounted only
  sort: SortKey;
  q?: string;
};

export const PRICE_PRESETS: { key: string; label: string; min?: number; max?: number }[] = [
  { key: "u10", label: "Under ₹10k", max: 10000 },
  { key: "10-25", label: "₹10k–25k", min: 10000, max: 25000 },
  { key: "25-60", label: "₹25k–60k", min: 25000, max: 60000 },
  { key: "60p", label: "₹60k+", min: 60000 },
];

/** Colour families: a product belongs to every family named in its colour text. */
export const COLOR_FAMILIES = [
  { key: "red", label: "Red", hex: "#b4232c", words: ["red", "scarlet", "crimson"] },
  { key: "maroon", label: "Maroon", hex: "#6b0f1a", words: ["maroon", "wine", "burgundy"] },
  { key: "pink", label: "Pink", hex: "#d6457a", words: ["pink", "rani", "rose", "magenta"] },
  { key: "yellow", label: "Yellow & gold", hex: "#e0a526", words: ["yellow", "mustard", "marigold", "saffron", "gold", "haldi"] },
  { key: "green", label: "Green", hex: "#2f7d4a", words: ["green", "mehendi", "parrot", "emerald"] },
  { key: "blue", label: "Blue", hex: "#1f4e8c", words: ["blue", "indigo", "navy", "peacock"] },
  { key: "teal", label: "Teal", hex: "#0f5257", words: ["teal", "turquoise"] },
  { key: "black", label: "Black", hex: "#1e1a17", words: ["black", "charcoal"] },
  { key: "ivory", label: "White & ivory", hex: "#f4ecdc", words: ["white", "ivory", "cream", "off-white"] },
  { key: "multi", label: "Multicolour", hex: "conic-gradient(#b4232c,#e0a526,#2f7d4a,#1f4e8c,#d6457a,#b4232c)", words: ["multi"] },
] as const;

export function colorFamilies(color: string | null | undefined): string[] {
  if (!color) return [];
  const c = color.toLowerCase();
  return COLOR_FAMILIES.filter((f) => f.words.some((w) => new RegExp(`\\b${w}`).test(c))).map((f) => f.key);
}

type SP = Record<string, string | string[] | undefined>;
const list = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v.join(",") : (v ?? "")).split(",").map((s) => s.trim()).filter(Boolean).slice(0, 20);
const num = (v: string | string[] | undefined) => {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined;
};

export function parseFilters(sp: SP): Filters {
  const preset = PRICE_PRESETS.find((p) => p.key === sp.price); // old ?price=u10 links (mega menu)
  const sort = String(sp.sort ?? "featured") as SortKey;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : undefined;
  return {
    category: list(sp.category),
    weave: list(sp.weave),
    fabric: list(sp.fabric),
    color: list(sp.color).filter((c) => COLOR_FAMILIES.some((f) => f.key === c)),
    min: num(sp.min) ?? preset?.min,
    max: num(sp.max) ?? preset?.max,
    stock: sp.stock === "1",
    sale: sp.sale === "1",
    sort: SORT_OPTIONS.some(([k]) => k === sort) ? sort : "featured",
    q: q || undefined,
  };
}

export function toQuery(f: Filters): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  for (const k of ["category", "weave", "fabric", "color"] as const) if (f[k].length) p.set(k, f[k].join(","));
  if (f.min !== undefined) p.set("min", String(f.min));
  if (f.max !== undefined) p.set("max", String(f.max));
  if (f.stock) p.set("stock", "1");
  if (f.sale) p.set("sale", "1");
  if (f.sort !== "featured") p.set("sort", f.sort);
  return p.toString();
}

export function activeCount(f: Filters) {
  return f.category.length + f.weave.length + f.fabric.length + f.color.length + (f.min !== undefined || f.max !== undefined ? 1 : 0) + (f.stock ? 1 : 0) + (f.sale ? 1 : 0);
}

export type CatalogProduct = {
  id: string; name: string; slug: string; description: string; price: number; compareAtPrice: number | null; stock: number;
  weave: string | null; fabric: string | null; color: string | null; images: string; featured: boolean; createdAt: Date;
  category: { slug: string };
};

type Facet = "category" | "weave" | "fabric" | "color" | "price" | "stock" | "sale";

/** Does p pass every filter except `skip`? (Skipping one gives "disjunctive" facet counts.) */
export function matches(p: CatalogProduct, f: Filters, skip?: Facet) {
  if (skip !== "category" && f.category.length && !f.category.includes(p.category.slug)) return false;
  if (skip !== "weave" && f.weave.length && !f.weave.includes(p.weave ?? "")) return false;
  if (skip !== "fabric" && f.fabric.length && !f.fabric.includes(p.fabric ?? "")) return false;
  if (skip !== "color" && f.color.length && !colorFamilies(p.color).some((c) => f.color.includes(c))) return false;
  if (skip !== "price" && f.min !== undefined && p.price < f.min) return false;
  if (skip !== "price" && f.max !== undefined && p.price > f.max) return false;
  if (skip !== "stock" && f.stock && p.stock <= 0) return false;
  if (skip !== "sale" && f.sale && !(p.compareAtPrice && p.compareAtPrice > p.price)) return false;
  if (f.q) {
    const q = f.q.toLowerCase();
    if (![p.name, p.description, p.color, p.weave, p.fabric].some((s) => s?.toLowerCase().includes(q))) return false;
  }
  return true;
}

const saving = (p: CatalogProduct) => (p.compareAtPrice && p.compareAtPrice > p.price ? (p.compareAtPrice - p.price) / p.compareAtPrice : 0);

export function sortProducts(ps: CatalogProduct[], sort: SortKey) {
  const s = [...ps];
  const byNew = (a: CatalogProduct, b: CatalogProduct) => +b.createdAt - +a.createdAt;
  switch (sort) {
    case "new": return s.sort(byNew);
    case "price-asc": return s.sort((a, b) => a.price - b.price);
    case "price-desc": return s.sort((a, b) => b.price - a.price);
    case "discount": return s.sort((a, b) => saving(b) - saving(a) || byNew(a, b));
    default: return s.sort((a, b) => Number(b.featured) - Number(a.featured) || Number(b.stock > 0) - Number(a.stock > 0) || byNew(a, b));
  }
}

const tally = (values: string[]) => values.reduce<Record<string, number>>((m, v) => ((m[v] = (m[v] ?? 0) + 1), m), {});

/** Counts for each option, given all the *other* active filters. */
export function facetCounts(all: CatalogProduct[], f: Filters) {
  const pool = (skip: Facet) => all.filter((p) => matches(p, f, skip));
  return {
    category: tally(pool("category").map((p) => p.category.slug)),
    weave: tally(pool("weave").flatMap((p) => (p.weave ? [p.weave] : []))),
    fabric: tally(pool("fabric").flatMap((p) => (p.fabric ? [p.fabric] : []))),
    color: tally(pool("color").flatMap((p) => colorFamilies(p.color))),
    stock: pool("stock").filter((p) => p.stock > 0).length,
    sale: pool("sale").filter((p) => saving(p) > 0).length,
  };
}
export type FacetCounts = ReturnType<typeof facetCounts>;
