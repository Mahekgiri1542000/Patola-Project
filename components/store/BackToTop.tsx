"use client";

import { getLenis } from "@/components/motion/MotionRoot";
import { usePrefs } from "@/components/prefs/PrefsProvider";

export function BackToTop() {
  const { t } = usePrefs();
  return (
    <button
      type="button"
      className="group inline-flex items-center gap-2 uppercase link-line"
      onClick={() => {
        const lenis = getLenis();
        if (lenis) lenis.scrollTo(0, { duration: 1.8 });
        else window.scrollTo({ top: 0, behavior: "smooth" });
      }}
    >
      {t("foot.top")}
      <span className="inline-block transition-transform duration-500 group-hover:-translate-y-1">↑</span>
    </button>
  );
}
