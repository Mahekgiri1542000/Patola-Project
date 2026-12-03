"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

// On large screens the section pins and its row slides sideways as you scroll down.
// On smaller screens it is a plain swipeable row.
export function HorizontalRail({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const section = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add("(min-width: 1024px) and (prefers-reduced-motion: no-preference)", () => {
      const distance = () => track.current!.scrollWidth - window.innerWidth;
      const tween = gsap.to(track.current, {
        x: () => -distance(),
        ease: "none",
        scrollTrigger: {
          trigger: section.current,
          start: "top top",
          end: () => `+=${distance()}`,
          pin: true,
          scrub: 0.8,
          invalidateOnRefresh: true,
          onUpdate: (self) => gsap.set(bar.current, { scaleX: self.progress }),
        },
      });
      return () => tween.scrollTrigger?.kill();
    });
    return () => mm.revert();
  }, []);

  return (
    <div ref={section} className={`relative overflow-hidden lg:flex lg:h-screen lg:flex-col lg:justify-center ${className}`}>
      <div
        ref={track}
        className="flex snap-x snap-mandatory gap-6 overflow-x-auto px-5 pb-6 [scrollbar-width:none] md:px-10 lg:w-max lg:snap-none lg:overflow-visible lg:pb-0"
      >
        {children}
      </div>
      <div className="mx-5 mt-10 hidden h-px bg-ink/15 md:mx-10 lg:block">
        <div ref={bar} className="h-px origin-left scale-x-0 bg-ink" />
      </div>
    </div>
  );
}
