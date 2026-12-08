// Languages, currencies and translation helpers shared by server and client code.
//
// Strings live in lib/i18n/dict/*.ts, one module per area of the store. Each exports `en`
// (the source of truth for keys) plus optional built-in translations. Admins can add more
// languages and override any string from /admin/languages; those are stored in the database
// and merged on top of these (see lib/i18n/server.ts).

import * as core from "./dict/core";
import * as shop from "./dict/shop";
import * as product from "./dict/product";
import * as checkout from "./dict/checkout";
import * as account from "./dict/account";
import * as orders from "./dict/orders";
import * as chat from "./dict/chat";
import * as notify from "./dict/notify";
import * as payments from "./dict/payments";
import type { Dict, LanguageInfo, T } from "./types";

export type { Dict, LanguageInfo, T, Tr } from "./types";

type Module = { en: Dict; hi?: Dict; gu?: Dict };
const MODULES: Record<string, Module> = { core, shop, product, checkout, account, orders, chat, notify, payments } as unknown as Record<string, Module>;

/** Every English string, keyed. Also the list of keys the admin translation editor shows. */
export const EN: Dict = Object.assign({}, ...Object.values(MODULES).map((m) => m.en));

/** Which area each key belongs to, for grouping in the admin editor. */
export const KEY_GROUP: Record<string, string> = Object.fromEntries(
  Object.entries(MODULES).flatMap(([group, m]) => Object.keys(m.en).map((k) => [k, group])),
);

const BUILTIN: Record<string, Dict> = {
  hi: Object.assign({}, ...Object.values(MODULES).map((m) => m.hi ?? {})),
  gu: Object.assign({}, ...Object.values(MODULES).map((m) => m.gu ?? {})),
};

/** Translations that ship with the code (no database), for a language. */
export const builtinDict = (lang: string): Dict => BUILTIN[lang] ?? {};

/** Languages created when the database has none yet. */
export const DEFAULT_LANGUAGES: LanguageInfo[] = [
  { code: "en", name: "English", native: "English", dir: "ltr", latin: true },
  { code: "hi", name: "Hindi", native: "हिन्दी", dir: "ltr", latin: false },
  { code: "gu", name: "Gujarati", native: "ગુજરાતી", dir: "ltr", latin: false },
];

export function makeT(dict: Dict): T {
  return (key, vars) => {
    let s = dict[key] ?? EN[key];
    if (s === undefined) return typeof vars === "string" ? vars : key;
    if (vars && typeof vars === "object") {
      for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
    }
    return s;
  };
}

/* ── Currency ─────────────────────────────────────────────── */

// Indicative rates from 1 INR. Orders are always charged in INR.
export const CURRENCIES = [
  { code: "INR", label: "Indian Rupee", sym: "₹", rate: 1 },
  { code: "USD", label: "US Dollar", sym: "$", rate: 0.0118 },
  { code: "EUR", label: "Euro", sym: "€", rate: 0.0102 },
  { code: "GBP", label: "British Pound", sym: "£", rate: 0.0089 },
  { code: "AED", label: "UAE Dirham", sym: "د.إ", rate: 0.0433 },
  { code: "CAD", label: "Canadian Dollar", sym: "C$", rate: 0.0163 },
  { code: "AUD", label: "Australian Dollar", sym: "A$", rate: 0.0179 },
] as const;
export type Cur = (typeof CURRENCIES)[number]["code"];

export const PREFS_COOKIE = "gp_prefs";
export type Prefs = { lang: string; cur: Cur };

/** Parse "hi.USD". `langs` is the list of enabled language codes. */
export function parsePrefs(v: string | undefined, langs: string[]): Prefs {
  const [l, c] = (v ?? "").split(".");
  return {
    lang: l && langs.includes(l) ? l : "en",
    cur: CURRENCIES.some((x) => x.code === c) ? (c as Cur) : "INR",
  };
}

const fmtCache = new Map<string, Intl.NumberFormat>();
export function formatMoney(inr: number, cur: Cur) {
  const c = CURRENCIES.find((x) => x.code === cur) ?? CURRENCIES[0];
  let f = fmtCache.get(cur);
  if (!f) {
    f = new Intl.NumberFormat(cur === "INR" ? "en-IN" : "en-US", { style: "currency", currency: cur, maximumFractionDigits: 0 });
    fmtCache.set(cur, f);
  }
  return f.format(cur === "INR" ? Math.round(inr) : cleanPrice(inr * c.rate));
}

/**
  Other currencies are estimates (orders are charged in rupees), so show clean shop-style numbers
  instead of raw conversions: 100–999 round up to the next price ending in 9 ($254 → $259),
  from 1,000 up to the next 10 ($2,183 → $2,190); under 100 just up to a whole number ($29.40 → $30).
*/
export function cleanPrice(v: number) {
  if (v <= 0) return 0;
  if (v < 100) return Math.ceil(v); // small amounts (e.g. delivery): just a whole number
  const nine = Math.ceil((v + 1) / 10) * 10 - 1;
  return nine < 1000 ? nine : Math.ceil(v / 10) * 10;
}

/** Language codes: 2–3 letters, optionally a region ("pt-BR"). */
export const LANG_CODE = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;

/** A dictionary key. Plain string, since admins can add keys' translations at runtime. */
export type DictKey = string;
