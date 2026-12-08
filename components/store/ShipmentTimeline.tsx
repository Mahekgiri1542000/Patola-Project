"use client";

import { usePrefs } from "@/components/prefs/PrefsProvider";

export type TimelineEvent = { id: string; status: string; location: string | null; note: string | null; occurredAt: Date | string };
type Props = {
  courier: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  events: TimelineEvent[];
  orderStatus: string;
};

/** Dates and times in the visitor's language ("hi" → hi-IN). */
function dateTimeFmt(lang: string) {
  const opts: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" };
  try {
    return new Intl.DateTimeFormat(lang.includes("-") ? lang : `${lang}-IN`, opts);
  } catch {
    return new Intl.DateTimeFormat("en-IN", opts);
  }
}

/** Courier details plus every tracking update, newest first. */
export function ShipmentTimeline({ courier, trackingNumber, trackingUrl, events, orderStatus }: Props) {
  const { t, lang } = usePrefs();
  const fmt = dateTimeFmt(lang);
  const sorted = [...events].sort((a, b) => +new Date(b.occurredAt) - +new Date(a.occurredAt));
  if (!trackingNumber && sorted.length === 0) {
    return (
      <p className="text-sm text-muted">
        {orderStatus === "CANCELLED"
          ? t("track.cancelled")
          : t("track.preparing")}
      </p>
    );
  }
  return (
    <div className="space-y-6">
      {trackingNumber && (
        <div className="flex flex-wrap items-center justify-between gap-4 bg-paper p-5">
          <div>
            <p className="eyebrow">{courier ?? t("track.courier")}</p>
            <p className="mt-1 font-mono text-lg tracking-wide">{trackingNumber}</p>
          </div>
          {trackingUrl && (
            <a href={trackingUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
              {t("track.courierSite")}
            </a>
          )}
        </div>
      )}
      <ol className="relative space-y-6 border-l border-ink/15 pl-6">
        {sorted.map((e, i) => (
          <li key={e.id} className="relative">
            <span
              className={`absolute -left-[29px] top-1.5 h-2.5 w-2.5 rotate-45 ${i === 0 ? "bg-maroon ring-4 ring-maroon/15" : "border border-ink/30 bg-ivory"}`}
              aria-hidden
            />
            <p className={`font-medium ${i === 0 ? "text-ink" : "text-ink/70"}`}>
              {t(`track.ev.${e.status}`, e.status)}
              {e.location && <span className="font-normal text-muted"> · {e.location}</span>}
            </p>
            {e.note && <p className="mt-0.5 text-sm text-muted">{e.note}</p>}
            <p className="mt-1 font-mono text-[13px] tracking-[0.08em] text-muted" suppressHydrationWarning>{fmt.format(new Date(e.occurredAt))}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
