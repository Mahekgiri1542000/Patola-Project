"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { usePrefs } from "@/components/prefs/PrefsProvider";

/** "10:42 am" in the visitor's language ("hi" → hi-IN). */
function time(d: Date, lang: string) {
  const opts: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit" };
  try {
    return d.toLocaleTimeString(lang.includes("-") ? lang : `${lang}-IN`, opts);
  } catch {
    return d.toLocaleTimeString("en-IN", opts);
  }
}

/** Re-fetches the server page every `seconds` while the tab is visible, so tracking stays live. */
export function LiveRefresh({ seconds = 60 }: { seconds?: number }) {
  const router = useRouter();
  const [at, setAt] = useState<Date | null>(null);
  const { t, lang } = usePrefs();

  useEffect(() => {
    setAt(new Date());
    const tick = () => {
      if (document.visibilityState === "visible") {
        router.refresh();
        setAt(new Date());
      }
    };
    const id = setInterval(tick, seconds * 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [router, seconds]);

  return (
    <p className="flex items-center gap-2 font-mono text-[10px] tracking-[0.12em] text-muted uppercase" aria-live="off">
      <span className="relative flex h-2 w-2" aria-hidden>
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-teal opacity-60" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-teal" />
      </span>
      {t("track.live")}
      {at && ` · ${t("track.updated", { time: time(at, lang) })}`}
    </p>
  );
}
