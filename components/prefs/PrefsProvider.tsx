"use client";

import { createContext, useCallback, useContext, useMemo, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EN, formatMoney, makeT, PREFS_COOKIE, type Cur, type Dict, type DictKey, type LanguageInfo, type Prefs, type T } from "@/lib/i18n";

type Ctx = Prefs & {
  t: T;
  money: (inr: number) => string;
  setPrefs: (p: Partial<Prefs>) => void;
  languages: LanguageInfo[];
  pending: boolean;
};

const PrefsContext = createContext<Ctx | null>(null);

export function PrefsProvider({
  initial,
  dict,
  languages,
  children,
}: {
  initial: Prefs;
  dict: Dict;
  languages: LanguageInfo[];
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const { lang, cur } = initial;

  const setPrefs = useCallback(
    (p: Partial<Prefs>) => {
      const next = { lang, cur, ...p };
      document.cookie = `${PREFS_COOKIE}=${next.lang}.${next.cur}; path=/; max-age=31536000; samesite=lax`;
      const info = languages.find((l) => l.code === next.lang);
      document.documentElement.lang = next.lang;
      document.documentElement.dir = info?.dir ?? "ltr";
      // Server components read the cookie, so re-render them.
      start(() => router.refresh());
    },
    [lang, cur, languages, router],
  );

  const value = useMemo<Ctx>(
    () => ({ lang, cur, t: makeT(dict), money: (n) => formatMoney(n, cur), setPrefs, languages, pending }),
    [lang, cur, dict, setPrefs, languages, pending],
  );
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

const FALLBACK: Ctx = {
  lang: "en",
  cur: "INR",
  t: makeT(EN),
  money: (n) => formatMoney(n, "INR"),
  setPrefs: () => {},
  languages: [],
  pending: false,
};

export function usePrefs() {
  return useContext(PrefsContext) ?? FALLBACK;
}

/** Translated text, for use inside server components. */
export function Tx({ k, vars }: { k: DictKey; vars?: Record<string, string | number> }) {
  return <>{usePrefs().t(k, vars)}</>;
}

/** A rupee amount shown in the visitor's chosen currency. */
export function Money({ inr, className }: { inr: number; className?: string }) {
  const { money } = usePrefs();
  return <span className={className}>{money(inr)}</span>;
}

/** "Under ₹10,000" / "₹10,000 से कम": word order comes from the translation ("{amount}"). */
export function PriceBound({ inr, kind }: { inr: number; kind: "under" | "above" }) {
  const { t, money } = usePrefs();
  return <>{t(kind === "under" ? "price.underAmt" : "price.aboveAmt", { amount: money(inr) })}</>;
}

export type { Cur };
