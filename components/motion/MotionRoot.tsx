"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger, SplitText);

/*
  Declarative motion. Server components opt in with attributes:

  data-split            heading lines rise out of a mask   ("load" = on mount, otherwise on scroll)
  data-reveal           fade + rise on scroll              (data-delay="0.2" optional)
  data-img-reveal       image uncovers from below, inner image settles from 1.25x
  data-parallax="0.15"  drifts against the scroll (fraction of its height)
  data-scrub-words      words light up as you scroll through the paragraph
  data-count="40"       counts up to the number            (data-suffix="+" optional)
  data-magnetic         pulls toward the pointer
  data-draw             a line that draws in from the left
  data-scroll-out="0.3" drifts up, fades and shrinks as its section scrolls away (the hero)
*/

let lenis: Lenis | null = null;
export const getLenis = () => lenis;

const ready = (el: Element) => el.setAttribute("data-motion-ready", "");

function animate(el: HTMLElement, reduced: boolean): (() => void) | void {
  ready(el);
  if (reduced) return;
  const delay = Number(el.dataset.delay ?? 0);

  if (el.hasAttribute("data-split")) {
    const onLoad = el.dataset.split === "load";
    const split = SplitText.create(el, {
      type: "lines",
      mask: "lines",
      // The masks get "split-line-mask" (globals.css): extra room so italic tails and descenders
      // (the "g" of "generations.") are not cut off by the mask's overflow: clip.
      linesClass: "split-line",
      autoSplit: true,
      onSplit: (self) =>
        gsap.from(self.lines, {
          yPercent: 135, // starts below the padded mask, so nothing peeks out before it rises
          rotate: 2,
          duration: 1.25,
          ease: "expo.out",
          stagger: 0.09,
          delay: onLoad ? 0.25 + delay : delay,
          scrollTrigger: onLoad ? undefined : { trigger: el, start: "top 88%", once: true },
        }),
    });
    gsap.set(el, { opacity: 1 });
    return () => split.revert();
  }

  if (el.hasAttribute("data-img-reveal")) {
    const inner = el.querySelector("img, svg, canvas");
    const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: "top 90%", once: true }, delay });
    tl.set(el, { opacity: 1 })
      .fromTo(el, { clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 1.4, ease: "expo.inOut" });
    if (inner) tl.fromTo(inner, { scale: 1.25 }, { scale: 1, duration: 1.8, ease: "expo.out" }, 0.1);
    return () => tl.scrollTrigger?.kill();
  }

  if (el.hasAttribute("data-reveal")) {
    const t = gsap.fromTo(
      el,
      { opacity: 0, y: 36 },
      { opacity: 1, y: 0, duration: 1.1, ease: "expo.out", delay, scrollTrigger: { trigger: el, start: "top 92%", once: true } },
    );
    return () => t.scrollTrigger?.kill();
  }

  if (el.hasAttribute("data-draw")) {
    const t = gsap.fromTo(
      el,
      { scaleX: 0, transformOrigin: "left center", opacity: 1 },
      { scaleX: 1, duration: 1.6, ease: "expo.inOut", delay, scrollTrigger: { trigger: el, start: "top 92%", once: true } },
    );
    return () => t.scrollTrigger?.kill();
  }

  if (el.hasAttribute("data-parallax")) {
    const amt = Number(el.dataset.parallax || 0.15) * 100;
    const t = gsap.fromTo(
      el,
      { yPercent: -amt / 2 },
      { yPercent: amt / 2, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true } },
    );
    return () => t.scrollTrigger?.kill();
  }

  if (el.hasAttribute("data-scroll-out")) {
    const amt = Number(el.dataset.scrollOut || 0.3);
    const section = el.closest("section") ?? el;
    const t = gsap.to(el, {
      yPercent: -amt * 60,
      opacity: 1 - amt * 2,
      scale: 1 - amt * 0.15,
      ease: "none",
      scrollTrigger: { trigger: section, start: "top top", end: "bottom top", scrub: true },
    });
    return () => {
      t.scrollTrigger?.kill();
      t.revert();
    };
  }

  if (el.hasAttribute("data-scrub-words")) {
    const split = SplitText.create(el, { type: "words" });
    const t = gsap.fromTo(
      split.words,
      { opacity: 0.14 },
      { opacity: 1, stagger: 0.1, ease: "none", scrollTrigger: { trigger: el, start: "top 80%", end: "bottom 45%", scrub: 0.6 } },
    );
    return () => {
      t.scrollTrigger?.kill();
      split.revert();
    };
  }

  if (el.hasAttribute("data-count")) {
    const end = Number(el.dataset.count);
    const suffix = el.dataset.suffix ?? "";
    const obj = { v: 0 };
    const t = gsap.to(obj, {
      v: end,
      duration: 2,
      ease: "power3.out",
      scrollTrigger: { trigger: el, start: "top 90%", once: true },
      onUpdate: () => (el.textContent = Math.round(obj.v) + suffix),
    });
    return () => t.scrollTrigger?.kill();
  }

  if (el.hasAttribute("data-magnetic") && matchMedia("(pointer: fine)").matches) {
    const xTo = gsap.quickTo(el, "x", { duration: 0.6, ease: "elastic.out(1, 0.4)" });
    const yTo = gsap.quickTo(el, "y", { duration: 0.6, ease: "elastic.out(1, 0.4)" });
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * 0.3);
      yTo((e.clientY - (r.top + r.height / 2)) * 0.3);
    };
    const leave = () => {
      xTo(0);
      yTo(0);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }
}

const SELECTOR =
  "[data-split]:not([data-motion-ready]),[data-reveal]:not([data-motion-ready]),[data-img-reveal]:not([data-motion-ready]),[data-parallax]:not([data-motion-ready]),[data-draw]:not([data-motion-ready]),[data-scrub-words]:not([data-motion-ready]),[data-count]:not([data-motion-ready]),[data-magnetic]:not([data-motion-ready]),[data-scroll-out]:not([data-motion-ready])";

export function MotionRoot() {
  const pathname = usePathname();

  // Smooth scrolling, driven by GSAP's ticker so ScrollTrigger stays in sync.
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1, touchMultiplier: 1.4 });
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis?.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      lenis?.destroy();
      lenis = null;
    };
  }, []);

  // Animate everything tagged, including elements React adds later
  // (new pages, filtered product grids, cart updates).
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cleanups = new Map<Element, () => void>();
    let frame = 0;
    let alive = true;

    const scan = () => {
      frame = 0;
      if (!alive) return;
      // Any change to the page can move elements (a filtered or re-sorted product grid reuses and reorders
      // the same cards), so scroll positions are always re-measured; otherwise a card moved up into view
      // keeps waiting for a scroll position it will never reach and stays invisible.
      // A trigger whose start is already passed fires on refresh, so the moved cards appear.
      for (const [el, undo] of cleanups) {
        if (!el.isConnected) {
          undo();
          cleanups.delete(el);
        }
      }
      document.querySelectorAll<HTMLElement>(SELECTOR).forEach((el) => {
        const undo = animate(el, reduced);
        if (undo) cleanups.set(el, undo);
      });
      ScrollTrigger.refresh();
    };

    document.fonts.ready.then(scan);
    const mo = new MutationObserver((records) => {
      // Counters rewrite their text every frame; that never moves anything, so it's not worth a re-measure.
      if (records.every((r) => r.target instanceof HTMLElement && r.target.hasAttribute("data-count"))) return;
      if (!frame) frame = requestAnimationFrame(scan);
    });
    mo.observe(document.body, { childList: true, subtree: true });

    // Layout changes that add no elements (grid column switch, images loading, accordions) change the
    // page height: re-measure then too.
    let lastH = document.body.scrollHeight;
    let resizeTimer = 0;
    const ro = new ResizeObserver(() => {
      const h = document.body.scrollHeight;
      if (h === lastH) return;
      lastH = h;
      clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => ScrollTrigger.refresh(), 120);
    });
    ro.observe(document.body);

    return () => {
      alive = false;
      mo.disconnect();
      ro.disconnect();
      clearTimeout(resizeTimer);
      cancelAnimationFrame(frame);
      cleanups.forEach((undo) => undo());
    };
  }, []);

  // New page: start at the top and re-measure.
  useEffect(() => {
    lenis?.scrollTo(0, { immediate: true, force: true });
    const id = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(id);
  }, [pathname]);

  return null;
}
