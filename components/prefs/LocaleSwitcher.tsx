"use client";

import { useEffect, useRef, useState } from "react";
import { CURRENCIES } from "@/lib/i18n";
import { usePrefs } from "./PrefsProvider";

// Floating language + currency picker, bottom-left.
export function LocaleSwitcher() {
  const { lang, cur, t, setPrefs, pending, languages } = usePrefs();
  const currentLang = languages.find((l) => l.code === lang) ?? { native: "English" };
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const current = CURRENCIES.find((c) => c.code === cur)!;
  // The browser knows currency names in nearly every language, including ones admins add later.
  const currencyName = (code: string, fallback: string) => {
    try {
      return new Intl.DisplayNames([lang, "en"], { type: "currency" }).of(code) ?? fallback;
    } catch {
      return fallback;
    }
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    addEventListener("pointerdown", onDown);
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("pointerdown", onDown);
      removeEventListener("keydown", onKey);
    };
  }, [open]);

  const option = (active: boolean) =>
    `flex w-full items-center gap-3 px-3 py-2 text-left text-[13px] transition-colors ${active ? "bg-maroon text-ivory" : "hover:bg-sand"}`;

  return (
    <div ref={root} className="fixed bottom-5 left-5 z-40 print:hidden">
      <div
        id="locale-panel"
        role="dialog"
        aria-label={t("pref.title")}
        className={`absolute bottom-full left-0 mb-3 w-[290px] origin-bottom-left border border-line bg-ivory shadow-[0_18px_50px_-20px_rgb(23_18_15/0.45)] transition-[opacity,transform] duration-300 ease-[var(--ease-out-expo)] ${
          open ? "scale-100 opacity-100" : "pointer-events-none scale-95 opacity-0"
        }`}
      >
        <p className="border-b border-line bg-maroon px-4 py-3 text-[11px] tracking-[0.16em] text-ivory uppercase">{t("pref.title")}</p>
        <div className="space-y-4 p-3">
          <fieldset>
            <legend className="mb-1.5 px-1 text-[10.5px] tracking-[0.14em] text-muted uppercase">{t("pref.language")}</legend>
            <div className="grid max-h-40 grid-cols-3 gap-1 overflow-y-auto" data-lenis-prevent>
              {languages.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  lang={l.code}
                  dir={l.dir}
                  aria-pressed={lang === l.code}
                  tabIndex={open ? 0 : -1}
                  onClick={() => setPrefs({ lang: l.code })}
                  className={`border px-2 py-2 text-[13px] transition-colors ${lang === l.code ? "border-maroon bg-maroon text-ivory" : "border-line hover:border-maroon"}`}
                >
                  {l.native}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-1.5 px-1 text-[10.5px] tracking-[0.14em] text-muted uppercase">{t("pref.currency")}</legend>
            <ul className="max-h-56 overflow-y-auto border border-line" data-lenis-prevent>
              {CURRENCIES.map((c) => (
                <li key={c.code}>
                  <button type="button" aria-pressed={cur === c.code} tabIndex={open ? 0 : -1} onClick={() => setPrefs({ cur: c.code })} className={option(cur === c.code)}>
                    <span aria-hidden className="grid h-6 w-7 place-items-center bg-sand/70 text-[11px] font-medium text-ink">{c.sym}</span>
                    <span className="flex-1">{currencyName(c.code, c.label)}</span>
                    <span className="font-mono text-[11px] opacity-70">{c.code}</span>
                  </button>
                </li>
              ))}
            </ul>
          </fieldset>
          <p className="px-1 text-[11px] leading-snug text-muted">{t("pref.note")}</p>
        </div>
      </div>

      <button
        type="button"
        aria-expanded={open}
        aria-controls="locale-panel"
        aria-label={`${t("pref.title")}: ${currentLang.native}, ${cur}`}
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 items-center gap-2 border border-line bg-ivory/95 px-3.5 text-[12px] shadow-[0_8px_24px_-12px_rgb(23_18_15/0.35)] backdrop-blur transition-colors hover:border-maroon"
      >
        <span aria-hidden className="grid h-6 min-w-6 place-items-center rounded-full bg-maroon px-1 text-[11px] text-ivory">{current.sym}</span>
        <span className="font-medium">{cur}</span>
        <span className="h-3.5 w-px bg-line" aria-hidden />
        <span>{currentLang.native}</span>
        {pending ? (
          <span className="h-3 w-3 animate-spin rounded-full border border-maroon border-t-transparent" aria-hidden />
        ) : (
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden className={`transition-transform ${open ? "rotate-180" : ""}`}>
            <path d="m6 15 6-6 6 6" />
          </svg>
        )}
      </button>
    </div>
  );
}
