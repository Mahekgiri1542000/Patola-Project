"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { useCart } from "./CartProvider";
import { ProductImage } from "@/components/PatolaArt";
import { getLenis } from "@/components/motion/MotionRoot";
import { usePrefs } from "@/components/prefs/PrefsProvider";

// Slide-out bag. Opens when something is added, or from the header's Bag link.
export function CartDrawer() {
  const { items, subtotal, count, setQty, remove, drawerOpen, setDrawerOpen } = useCart();
  const pathname = usePathname();
  const { t, money, cur } = usePrefs();
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  // Close when the page changes
  useEffect(() => setDrawerOpen(false), [pathname, setDrawerOpen]);

  useEffect(() => {
    const r = root.current!;
    const p = panel.current!;
    const lenis = getLenis();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const d = reduced ? 0 : 1;

    if (drawerOpen) {
      returnFocus.current = document.activeElement as HTMLElement;
      lenis?.stop();
      document.body.style.overflow = "hidden";
      gsap.set(r, { visibility: "visible" });
      gsap.to(r.querySelector("[data-scrim]"), { opacity: 1, duration: 0.5 * d });
      gsap.fromTo(p, { x: 0, xPercent: 100 }, { x: 0, xPercent: 0, duration: 0.9 * d, ease: "expo.out" });
      gsap.fromTo(p.querySelectorAll("[data-line]"), { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 0.7 * d, stagger: 0.05, delay: 0.2 * d, ease: "expo.out" });
      closeBtn.current?.focus();
    } else {
      lenis?.start();
      document.body.style.overflow = "";
      gsap.to(r.querySelector("[data-scrim]"), { opacity: 0, duration: 0.4 * d });
      gsap.to(p, { x: 0, xPercent: 100, duration: 0.6 * d, ease: "expo.inOut", onComplete: () => gsap.set(r, { visibility: "hidden" }) });
      returnFocus.current?.focus?.();
    }
  }, [drawerOpen]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawerOpen(false);
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [drawerOpen, setDrawerOpen]);

  return (
    <div ref={root} className="invisible fixed inset-0 z-[60]" aria-hidden={!drawerOpen}>
      <div data-scrim className="absolute inset-0 bg-ink/50 opacity-0 backdrop-blur-[2px]" onClick={() => setDrawerOpen(false)} />
      <aside
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={t("bag.title")}
        className="absolute inset-y-0 right-0 flex w-full max-w-[460px] flex-col bg-ivory shadow-2xl"
        style={{ transform: "translateX(100%)" }}
      >
        <div className="flex items-center justify-between border-b border-ink/10 px-6 py-5">
          <h2 className="text-3xl">
            {t("bag.title")} <span className="font-mono text-xs text-muted align-middle">({count})</span>
          </h2>
          <button
            ref={closeBtn}
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="font-mono text-[13px] tracking-[0.14em] uppercase link-line"
            tabIndex={drawerOpen ? 0 : -1}
          >
            {t("bag.close")} ×
          </button>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
            <p className="font-display text-4xl">{t("bag.empty")}</p>
            <Link href="/shop" className="btn btn-primary" tabIndex={drawerOpen ? 0 : -1}>{t("bag.explore")}</Link>
          </div>
        ) : (
          <>
            <p className="bg-teal px-6 py-2.5 font-mono text-[13px] tracking-[0.14em] text-ivory uppercase">
              ✦ {t("bag.ship")}
            </p>
            <ul className="flex-1 divide-y divide-ink/10 overflow-y-auto px-6" data-lenis-prevent>
              {items.map((i) => (
                <li key={i.productId} className="flex gap-4 py-5" data-line>
                  <Link href={`/product/${i.slug}`} className="h-28 w-21 shrink-0 overflow-hidden bg-sand" tabIndex={drawerOpen ? 0 : -1}>
                    <ProductImage src={i.image} name={i.name} seed={i.slug} className="h-full w-full" />
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-3">
                      <Link href={`/product/${i.slug}`} className="font-display text-xl leading-tight hover:text-maroon" tabIndex={drawerOpen ? 0 : -1}>
                        {i.name}
                      </Link>
                      <span className="shrink-0 font-mono text-sm">{money(i.price * i.quantity)}</span>
                    </div>
                    <div className="mt-auto flex items-center justify-between pt-3">
                      <div className="flex h-8 items-center border border-ink/20 font-mono text-xs">
                        <button type="button" className="h-full px-3 hover:bg-ink hover:text-ivory disabled:opacity-30" onClick={() => setQty(i.productId, i.quantity - 1)} disabled={i.quantity <= 1} aria-label={`Decrease ${i.name}`} tabIndex={drawerOpen ? 0 : -1}>−</button>
                        <span className="w-6 text-center" aria-live="polite">{i.quantity}</span>
                        <button type="button" className="h-full px-3 hover:bg-ink hover:text-ivory disabled:opacity-30" onClick={() => setQty(i.productId, i.quantity + 1)} disabled={i.quantity >= Math.min(i.maxStock, 10)} aria-label={`Increase ${i.name}`} tabIndex={drawerOpen ? 0 : -1}>+</button>
                      </div>
                      <button type="button" className="font-mono text-[13px] tracking-[0.14em] text-muted uppercase link-line hover:text-maroon" onClick={() => remove(i.productId)} tabIndex={drawerOpen ? 0 : -1}>
                        {t("bag.remove")}
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <div className="space-y-4 border-t border-ink/15 bg-paper px-6 py-6">
              <div className="flex items-baseline justify-between">
                <span>{t("bag.subtotal")}</span>
                <span className="font-mono text-lg">{money(subtotal)}</span>
              </div>
              <p className="text-xs text-muted">{t("bag.taxes")}{cur !== "INR" && ` ${t("bag.inrNote")}`}</p>
              <div className="grid grid-cols-2 gap-3">
                <Link href="/cart" className="btn btn-outline" tabIndex={drawerOpen ? 0 : -1}>{t("bag.view")}</Link>
                <Link href="/checkout" className="btn btn-primary" tabIndex={drawerOpen ? 0 : -1}>{t("bag.checkout")}</Link>
              </div>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
