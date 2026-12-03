"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { useCart } from "./CartProvider";
import { usePrefs } from "@/components/prefs/PrefsProvider";

export function CartButton() {
  const { count, ready, setDrawerOpen } = useCart();
  const { t } = usePrefs();
  const badge = useRef<HTMLSpanElement>(null);
  const prev = useRef(count);

  // Little bounce when something is added
  useEffect(() => {
    if (ready && count > prev.current && badge.current) {
      gsap.fromTo(badge.current, { scale: 1.8, rotate: -12 }, { scale: 1, rotate: 0, duration: 0.8, ease: "elastic.out(1, 0.4)" });
    }
    prev.current = count;
  }, [count, ready]);

  return (
    <Link
      href="/cart"
      className="relative grid h-10 w-10 place-items-center transition-colors hover:text-maroon"
      aria-label={t("product.bagAria", { n: count })}
      onClick={(e) => {
        // Open the slide-out bag instead of leaving the page (ctrl/cmd-click still opens the page)
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        setDrawerOpen(true);
      }}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 8Z" />
        <path d="M9 8V6a3 3 0 0 1 6 0v2" />
      </svg>
      {count > 0 && (
        <span
          ref={badge}
          className="absolute right-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-maroon px-1 text-[10px] font-medium text-ivory"
        >
          {count}
        </span>
      )}
    </Link>
  );
}
