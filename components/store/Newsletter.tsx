"use client";

import { useState } from "react";
import { usePrefs } from "@/components/prefs/PrefsProvider";

/* Footer sign-up for "Letters from the loom". */
export function Newsletter() {
  const { t } = usePrefs();
  const [state, setState] = useState<"idle" | "busy" | "ok" | "err">("idle");
  const [msg, setMsg] = useState("");

  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const email = new FormData(e.currentTarget).get("email")?.toString() ?? "";
        setState("busy");
        const res = await fetch("/api/newsletter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }).catch(() => null);
        const data = await res?.json().catch(() => null);
        setState(res?.ok ? "ok" : "err");
        setMsg(data?.message ?? data?.error ?? t("news.err"));
      }}
    >
      <h4 className="font-display text-[26px] leading-tight text-ivory">{t("news.title")}</h4>
      <p className="max-w-sm text-[15px] leading-relaxed">{t("news.sub")}</p>
      {state === "ok" ? (
        <p className="border border-ivory/25 px-4 py-3 text-[15px] text-ivory" role="status">✓ {msg}</p>
      ) : (
        <div className="flex max-w-sm border border-ivory/30 focus-within:border-ivory">
          <label htmlFor="news-email" className="sr-only">{t("news.ph")}</label>
          <input
            id="news-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder={t("news.ph")}
            className="min-w-0 flex-1 bg-transparent px-4 py-3 text-[15px] text-ivory placeholder:text-ivory/65 focus:outline-none"
          />
          <button type="submit" disabled={state === "busy"} className="bg-ivory px-4 text-[13px] font-medium tracking-[0.08em] text-maroon-dark uppercase transition-colors hover:bg-marigold disabled:opacity-60">
            {t("news.cta")}
          </button>
        </div>
      )}
      {state === "err" && <p className="text-[13px] text-marigold" role="alert">{msg}</p>}
    </form>
  );
}
