"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

// An endless row of words. Scrolling pushes it faster, and scrolling up runs it backwards.
export function VelocityMarquee({ items, className = "" }: { items: string[]; className?: string }) {
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = track.current!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let x = 0;
    let dir = 1;
    let boost = 0;
    const st = ScrollTrigger.create({
      trigger: el,
      start: "top bottom",
      end: "bottom top",
      onUpdate: (self) => {
        dir = self.direction;
        boost = Math.min(Math.abs(self.getVelocity()) / 120, 18);
      },
    });
    const tick = (_t: number, dt: number) => {
      const half = el.scrollWidth / 2;
      x -= (0.04 + boost * 0.05) * dt * dir;
      boost *= 0.92;
      if (x <= -half) x += half;
      if (x > 0) x -= half;
      gsap.set(el, { x });
    };
    gsap.ticker.add(tick);
    return () => {
      gsap.ticker.remove(tick);
      st.kill();
    };
  }, []);

  const row = (hidden: boolean) => (
    <ul className="flex shrink-0 items-center" aria-hidden={hidden}>
      {items.map((t, i) => (
        <li key={i} className="flex items-center gap-[4vw] pr-[4vw]">
          <span className={i % 2 ? "italic" : ""}>{t}</span>
          <svg viewBox="0 0 30 30" className="h-[0.5em] w-[0.5em] text-marigold" aria-hidden>
            <path d="M15 1 29 15 15 29 1 15Z" fill="currentColor" />
          </svg>
        </li>
      ))}
    </ul>
  );

  return (
    <div className={`overflow-hidden ${className}`}>
      <div ref={track} className="marquee-track">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
