"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";

// A small dot that tracks the pointer and a ring that trails it.
// The ring grows over links; over [data-cursor="view"] it fills and says "View".
export function Cursor() {
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!matchMedia("(pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const d = dot.current!;
    const r = ring.current!;
    gsap.set([d, r], { xPercent: -50, yPercent: -50, opacity: 0 });

    const dx = gsap.quickTo(d, "x", { duration: 0.08 });
    const dy = gsap.quickTo(d, "y", { duration: 0.08 });
    const rx = gsap.quickTo(r, "x", { duration: 0.5, ease: "power3.out" });
    const ry = gsap.quickTo(r, "y", { duration: 0.5, ease: "power3.out" });

    let mode = "";
    const setMode = (next: string) => {
      if (next === mode) return;
      mode = next;
      const view = next === "view";
      gsap.to(r, {
        width: view ? 88 : next === "link" ? 56 : 32,
        height: view ? 88 : next === "link" ? 56 : 32,
        backgroundColor: view ? "rgba(217,154,43,1)" : "rgba(217,154,43,0)",
        borderColor: view ? "rgba(217,154,43,1)" : "rgba(244,238,228,0.7)",
        duration: 0.5,
        ease: "expo.out",
      });
      r.style.mixBlendMode = view ? "normal" : "difference";
      gsap.to(label.current, { opacity: view ? 1 : 0, scale: view ? 1 : 0.6, duration: 0.3 });
      gsap.to(d, { scale: next ? 0 : 1, duration: 0.3 });
    };

    let px = -1;
    let py = -1;
    const pick = (t: Element | null) => {
      const v = t?.closest?.("[data-cursor]") as HTMLElement | null;
      if (v) setMode(v.dataset.cursor ?? "link");
      else if (t?.closest?.("a, button, label, select, [role=button]")) setMode("link");
      else setMode("");
    };
    const move = (e: PointerEvent) => {
      gsap.to([d, r], { opacity: 1, duration: 0.3, overwrite: "auto" });
      px = e.clientX;
      py = e.clientY;
      dx(px);
      dy(py);
      rx(px);
      ry(py);
      pick(e.target as Element | null);
    };
    // Content moves under a still pointer while scrolling: re-check what is there.
    const onScroll = () => {
      if (px >= 0) pick(document.elementFromPoint(px, py));
    };
    const leave = () => gsap.to([d, r], { opacity: 0, duration: 0.3 });
    const down = () => gsap.to(r, { scale: 0.85, duration: 0.2 });
    const up = () => gsap.to(r, { scale: 1, duration: 0.4, ease: "elastic.out(1,0.5)" });

    window.addEventListener("pointermove", move);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", onScroll);
      document.documentElement.removeEventListener("pointerleave", leave);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
    };
  }, []);

  return (
    <>
      <div ref={dot} className="cursor-dot h-1.5 w-1.5 rounded-full bg-ivory opacity-0 mix-blend-difference" aria-hidden />
      <div
        ref={ring}
        className="cursor-ring grid h-8 w-8 place-items-center rounded-full border opacity-0"
        style={{ borderColor: "rgba(244,238,228,0.7)", mixBlendMode: "difference" }}
        aria-hidden
      >
        <span ref={label} className="font-mono text-[10px] tracking-[0.15em] text-ink uppercase opacity-0">View</span>
      </div>
    </>
  );
}
