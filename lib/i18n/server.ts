import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { builtinDict, DEFAULT_LANGUAGES, EN, makeT, parsePrefs, PREFS_COOKIE, type Dict, type LanguageInfo } from "./index";

/*
  Languages and admin-edited strings change rarely, so they're held in memory and
  reloaded only when an admin saves (invalidateI18n) or after a minute, whichever is first.
  (Single-server cache; with several instances, keep the one-minute expiry or move it to Redis.)
*/
type Store = { at: number; languages: (LanguageInfo & { enabled: boolean })[]; overrides: Map<string, Dict> };
const g = globalThis as unknown as { __i18n?: Store | null };
const TTL = 60_000;

async function load(): Promise<Store> {
  if (g.__i18n && Date.now() - g.__i18n.at < TTL) return g.__i18n;

  let rows = await prisma.language.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  if (rows.length === 0) {
    await prisma.language.createMany({ data: DEFAULT_LANGUAGES.map((l, i) => ({ ...l, sortOrder: i })) });
    rows = await prisma.language.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  }
  const overrides = new Map<string, Dict>();
  for (const t of await prisma.translation.findMany()) {
    let d = overrides.get(t.lang);
    if (!d) overrides.set(t.lang, (d = {}));
    d[t.key] = t.value;
  }
  g.__i18n = {
    at: Date.now(),
    languages: rows.map((r) => ({ code: r.code, name: r.name, native: r.native, dir: r.dir === "rtl" ? "rtl" : "ltr", latin: r.latin, enabled: r.enabled })),
    overrides,
  };
  return g.__i18n;
}

/** Call after any admin change to languages or translations. */
export function invalidateI18n() {
  g.__i18n = null;
}

export async function getAllLanguages() {
  return (await load()).languages;
}

export async function getLanguages(): Promise<LanguageInfo[]> {
  return (await load()).languages.filter((l) => l.enabled).map(({ enabled: _e, ...l }) => l);
}

/** The full dictionary for a language: English, then built-in translations, then admin edits. */
export async function getDict(lang: string): Promise<Dict> {
  const store = await load();
  if (lang === "en") return { ...EN, ...(store.overrides.get("en") ?? {}) };
  return { ...EN, ...builtinDict(lang), ...(store.overrides.get(lang) ?? {}) };
}

export const getPrefs = cache(async () => {
  const langs = await getLanguages();
  return parsePrefs((await cookies()).get(PREFS_COOKIE)?.value, langs.map((l) => l.code));
});

export const getT = cache(async () => makeT(await getDict((await getPrefs()).lang)));

/* ── Catalogue content (product and category names/descriptions) ── */

type Field = "name" | "description" | "fabric" | "color";
type Named = { id: string; name?: string; description?: string | null; fabric?: string | null; color?: string | null; slug?: string };

/** Which fields of each kind of record can be translated in /admin/languages. */
export const CONTENT_FIELDS = {
  product: ["name", "description", "fabric", "color"],
  category: ["name", "description"],
  coupon: ["description"],
} as const satisfies Record<string, readonly Field[]>;
export type ContentEntity = keyof typeof CONTENT_FIELDS;

async function localize<E extends Named>(entity: ContentEntity, items: E[]): Promise<E[]> {
  const { lang } = await getPrefs();
  if (lang === "en" || items.length === 0) return items;
  const [rows, dict] = await Promise.all([
    prisma.contentTranslation.findMany({ where: { lang, entity, entityId: { in: items.map((i) => i.id) } } }),
    getDict(lang),
  ]);
  const map = new Map(rows.map((r) => [`${r.entityId}:${r.field}`, r.value]));
  // Categories also have interface strings "cat.<slug>" / "catd.<slug>" for the built-in collections.
  const builtin = (i: E, f: Field) => {
    if (entity !== "category" || !i.slug || (f !== "name" && f !== "description")) return undefined;
    const k = `${f === "name" ? "cat" : "catd"}.${i.slug}`;
    return dict[k] !== EN[k] ? dict[k] : undefined;
  };
  return items.map((i) => {
    const out = { ...i };
    for (const f of CONTENT_FIELDS[entity] as readonly Field[]) {
      if (out[f] === undefined || out[f] === null) continue;
      const v = map.get(`${i.id}:${f}`) || builtin(i, f);
      if (v) (out as Named)[f] = v;
    }
    return out;
  });
}

/** Swap in translated text where an admin (or the built-in dictionary) has it. Each item needs `id`. */
export const localizeProducts = <E extends Named>(items: E[]) => localize("product", items);
export const localizeCategories = <E extends Named>(items: E[]) => localize("category", items);
export const localizeCoupons = <E extends Named>(items: E[]) => localize("coupon", items);

/** Order lines keep the product name from when they were bought; show the current translation when the product still exists. */
export async function localizeOrderItems<I extends { name: string; productId: string | null }>(items: I[]): Promise<I[]> {
  const { lang } = await getPrefs();
  const ids = [...new Set(items.map((i) => i.productId).filter((x): x is string => !!x))];
  if (lang === "en" || ids.length === 0) return items;
  const rows = await prisma.contentTranslation.findMany({ where: { lang, entity: "product", field: "name", entityId: { in: ids } } });
  const names = new Map(rows.map((r) => [r.entityId, r.value]));
  return items.map((i) => (i.productId && names.get(i.productId) ? { ...i, name: names.get(i.productId)! } : i));
}
