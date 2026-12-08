"use client";

import { usePrefs } from "@/components/prefs/PrefsProvider";

const STEPS = ["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED"] as const;

// Placed → Confirmed → Shipped → Delivered, with the current step highlighted.
export function OrderProgress({ status, compact = false }: { status: string; compact?: boolean }) {
  const { t } = usePrefs();
  if (status === "CANCELLED") {
    return <p className="font-mono text-[13px] tracking-[0.12em] text-muted uppercase">{t("orders.cancelledNote")}</p>;
  }
  const at = Math.max(0, STEPS.findIndex((s) => s === status));
  return (
    <ol className="grid grid-cols-4" aria-label={t("orders.progressLabel", { step: t(`orders.step.${STEPS[at]}`) })}>
      {STEPS.map((key, i) => {
        const done = i <= at;
        return (
          <li key={key} className="relative" aria-current={i === at ? "step" : undefined}>
            <div className="flex items-center">
              <span
                className={`relative z-10 h-2.5 w-2.5 shrink-0 rotate-45 ${done ? "bg-maroon" : "border border-ink/30 bg-ivory"} ${
                  i === at ? "ring-4 ring-maroon/15" : ""
                }`}
              />
              {i < STEPS.length - 1 && <span className={`h-px flex-1 ${i < at ? "bg-maroon" : "bg-ink/15"}`} />}
            </div>
            <p className={`mt-2.5 font-mono tracking-[0.1em] uppercase ${compact ? "text-[12px]" : "text-[13px]"} ${done ? "text-ink" : "text-muted/70"}`}>
              {t(`orders.step.${key}`)}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
