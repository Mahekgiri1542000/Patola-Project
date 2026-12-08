"use client";

import { useEffect, useRef, useState } from "react";
import { CURRENCIES } from "@/lib/i18n";
import { usePrefs } from "./PrefsProvider";

/*
  Language + currency picker. It used to float bottom-left over the page; now it sits in the header
  (opens downwards), in the footer (opens upwards, on maroon) and in the phone menu.
*/
type Variant = "header" | "footer" | "menu";

export function LocaleSwitcher({ variant = "header" }: { variant?: Variant }) {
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
    <div ref={root} className={`relative print:hidden ${variant === "header" ? "hidden md:block" : ""}`}>
      <div
        id={`locale-panel-${variant}`}
        role="dialog"
        aria-label={t("pref.title")}
        className={`absolute z-50 w-[290px] border border-line bg-ivory text-ink shadow-[0_18px_50px_-20px_rgb(23_18_15/0.45)] transition-[opacity,transform] duration-300 ease-[var(--ease-out-expo)] ${
          variant === "header" ? "right-0 top-full mt-2 origin-top-right" : "bottom-full left-0 mb-3 origin-bottom-left"
        } ${
          open ? "scale-100 opacity-100" : "pointer-events-none scale-95 opacity-0"
        }`}
      >
        <p className="border-b border-line bg-maroon px-4 py-3 text-[13px] tracking-[0.12em] text-ivory uppercase">{t("pref.title")}</p>
        <div className="space-y-4 p-3">
          <fieldset>
            <legend className="mb-1.5 px-1 text-[13px] tracking-[0.1em] text-muted uppercase">{t("pref.language")}</legend>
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
            <legend className="mb-1.5 px-1 text-[13px] tracking-[0.1em] text-muted uppercase">{t("pref.currency")}</legend>
            <ul className="max-h-56 overflow-y-auto border border-line" data-lenis-prevent>
              {CURRENCIES.map((c) => (
                <li key={c.code}>
                  <button type="button" aria-pressed={cur === c.code} tabIndex={open ? 0 : -1} onClick={() => setPrefs({ cur: c.code })} className={option(cur === c.code)}>
                    <span aria-hidden className="grid h-6 w-7 place-items-center bg-sand/70 text-[11px] font-medium text-ink">{c.sym}</span>
                    <span className="flex-1">{currencyName(c.code, c.label)}</span>
                    <span className="font-mono text-[13px] opacity-70">{c.code}</span>
                  </button>
                </li>
              ))}
            </ul>
          </fieldset>
          <p className="px-1 text-[13px] leading-snug text-muted">{t("pref.note")}</p>
        </div>
      </div>

      <button
        type="button"
        aria-expanded={open}
        aria-controls={`locale-panel-${variant}`}
        aria-label={`${t("pref.title")}: ${currentLang.native}, ${cur}`}
        onClick={() => setOpen((o) => !o)}
        className={
          variant === "header"
            ? "flex h-10 items-center gap-2 px-2 text-[13px] transition-colors hover:text-maroon"
            : variant === "footer"
              ? "flex h-11 items-center gap-2 border border-ivory/25 px-3.5 text-[13px] text-ivory transition-colors hover:border-ivory"
              : "flex h-12 w-full items-center gap-2 border border-line px-4 text-[15px] transition-colors hover:border-maroon"
        }
      >
        <span aria-hidden className={`grid h-6 min-w-6 place-items-center rounded-full px-1 text-[12px] ${variant === "footer" ? "bg-ivory text-maroon-dark" : "bg-maroon text-ivory"}`}>{current.sym}</span>
        <span className="font-medium">{cur}</span>
        <span className={`h-3.5 w-px ${variant === "footer" ? "bg-ivory/30" : "bg-line"}`} aria-hidden />
        <span>{currentLang.native}</span>
        {pending ? (
          <span className="h-3 w-3 animate-spin rounded-full border border-maroon border-t-transparent" aria-hidden />
        ) : (
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden className={`transition-transform ${(variant === "header") !== open ? "rotate-180" : ""} ${variant === "menu" ? "ml-auto" : ""}`}>
            <path d="m6 15 6-6 6 6" />
          </svg>
        )}
      </button>
    </div>
  );
}
