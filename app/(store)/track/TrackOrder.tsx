"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Field } from "@/components/forms/Field";
import { StatusBadge } from "@/components/StatusBadge";
import { OrderProgress } from "@/components/store/OrderProgress";
import { ShipmentTimeline } from "@/components/store/ShipmentTimeline";
import { usePrefs } from "@/components/prefs/PrefsProvider";
import { lookupOrder, type TrackResult } from "./actions";

/** Locale for dates and times in the visitor's language ("hi" → hi-IN). */
function locale(lang: string) {
  const l = lang.includes("-") ? lang : `${lang}-IN`;
  try {
    return Intl.DateTimeFormat.supportedLocalesOf(l).length ? l : "en-IN";
  } catch {
    return "en-IN";
  }
}

export function TrackOrder() {
  const { t, lang } = usePrefs();
  const loc = locale(lang);
  const [result, setResult] = useState<TrackResult | null>(null);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const [pending, start] = useTransition();
  const query = useRef<{ orderNumber: string; contact: string } | null>(null);

  const run = () =>
    start(async () => {
      if (!query.current) return;
      const res = await lookupOrder(query.current.orderNumber, query.current.contact);
      setResult(res);
      setCheckedAt(new Date());
    });

  // Live: re-check every minute while the shipment is on its way and the tab is visible.
  const live = result?.ok && result.status === "SHIPPED";
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => document.visibilityState === "visible" && run(), 60_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);

  return (
    <div className="grid gap-14 lg:grid-cols-[420px_1fr] lg:gap-20">
      <form
        className="h-fit space-y-8 bg-paper p-7"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          query.current = { orderNumber: String(fd.get("orderNumber") || ""), contact: String(fd.get("contact") || "") };
          run();
        }}
      >
        <Field id="orderNumber" label={t("track.number")} icon="note" required autoComplete="off" hint={t("track.numberHint")} className="[&_input]:uppercase" />
        <Field id="contact" label={t("track.contact")} icon="mail" required autoComplete="email" />
        <button className="btn btn-primary w-full" disabled={pending}>{pending ? t("track.looking") : t("track.submit")}</button>
      </form>

      <div aria-live="polite">
        {!result && (
          <p className="max-w-md text-muted">
            {t("track.intro")}
          </p>
        )}
        {result && !result.ok && <p className="alert-error" role="alert">{result.error}</p>}
        {result?.ok && (
          <div className="space-y-12">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ink/15 pb-6">
              <div>
                <p className="eyebrow mb-3">
                  {t("orders.placed", { date: new Date(result.placedAt).toLocaleDateString(loc, { day: "2-digit", month: "short", year: "numeric" }) })} ·{" "}
                  {t(result.itemCount === 1 ? "track.itemTo" : "track.itemsTo", { n: result.itemCount, city: result.city })}
                </p>
                <h2 className="font-mono text-3xl tracking-tight">{result.orderNumber}</h2>
              </div>
              <div className="flex flex-col items-end gap-2">
                <StatusBadge status={result.status} label={t(`orders.status.${result.status}`, result.status.toLowerCase())} />
                {live && checkedAt && (
                  <p className="flex items-center gap-2 font-mono text-[13px] tracking-[0.12em] text-muted uppercase">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-teal" aria-hidden />
                    {t("track.liveChecked", { time: checkedAt.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" }) })}
                  </p>
                )}
              </div>
            </div>
            <OrderProgress status={result.status} />
            <ShipmentTimeline
              courier={result.courier}
              trackingNumber={result.trackingNumber}
              trackingUrl={result.trackingUrl}
              events={result.events}
              orderStatus={result.status}
            />
          </div>
        )}
      </div>
    </div>
  );
}
