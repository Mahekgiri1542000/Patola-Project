"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export type MarqueeItem = { text: string; icon?: React.ReactNode };

/*
  An endless row of words. Scrolling pushes it faster, and scrolling up runs it backwards.
  `reverse` runs it the other way (for a second row underneath). Items can carry a small icon,
  drawn in a ring before the word; otherwise a gold diamond separates them.
  The edges fade out (mask), so words don't get chopped at the screen edge.
*/
export function VelocityMarquee({
  items,
  className = "",
  alternate = ["", ""],
  reverse = false,
  speed = 0.04,
}: {
  items: MarqueeItem[];
  className?: string;
  /** Classes for even and odd words (e.g. upright / italic) */
  alternate?: [string, string];
  reverse?: boolean;
  speed?: number;
}) {
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = track.current!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let x = reverse ? -el.scrollWidth / 2 : 0;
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
      x -= (speed + boost * 0.05) * dt * dir * (reverse ? -1 : 1);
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
  }, [reverse, speed]);

  const row = (hidden: boolean) => (
    <ul className="flex shrink-0 items-center" aria-hidden={hidden}>
      {items.map((it, i) => (
        <li key={i} className="flex items-center gap-[0.45em] pr-[1.3em]">
          {it.icon ? (
            <span className="grid h-[1.05em] w-[1.05em] shrink-0 place-items-center rounded-full border border-current/25 text-marigold" aria-hidden>
              {it.icon}
            </span>
          ) : (
            <svg viewBox="0 0 30 30" className="h-[0.45em] w-[0.45em] shrink-0 text-marigold" aria-hidden>
              <path d="M15 1 29 15 15 29 1 15Z" fill="currentColor" />
            </svg>
          )}
          <span className={alternate[i % 2]}>{it.text}</span>
        </li>
      ))}
    </ul>
  );

  return (
    <div className={`overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)] ${className}`}>
      <div ref={track} className="marquee-track">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
