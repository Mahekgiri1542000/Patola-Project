"use client";

import { useEffect, useState } from "react";
import { INTRO_COOKIE } from "./intro-config";

/*
  The opening curtain on a shopper's first visit of the session.
  It runs entirely on CSS (see .intro in globals.css), so it plays from the first paint, before any JavaScript loads.
  This component only remembers that it has played (a session cookie read by the home page)
  and removes itself once the curtains have opened.
*/
export function Intro({ kicker }: { kicker: string }) {
  const [gone, setGone] = useState(false);

  useEffect(() => {
    document.cookie = `${INTRO_COOKIE}=1; path=/; SameSite=Lax`;
    const id = setTimeout(() => setGone(true), 3400); // backup if animationend never fires
    return () => clearTimeout(id);
  }, []);

  if (gone) return null;

  const word = (text: string, from: number, italic = false) => (
    <span className={`intro-word ${italic ? "italic" : ""}`}>
      {[...text].map((ch, i) => (
        <span key={i} className="intro-char" style={{ animationDelay: `${from + i * 0.045}s` }}>
          {ch}
        </span>
      ))}
    </span>
  );

  return (
    <div className="intro" aria-hidden onAnimationEnd={(e) => e.target === e.currentTarget && setGone(true)}>
      <div className="intro-panel intro-panel-top"><span className="ikat-band intro-band" /></div>
      <div className="intro-panel intro-panel-bottom"><span className="ikat-band intro-band" /></div>

      <div className="intro-center">
        <svg className="intro-mark" width="72" height="72" viewBox="0 0 30 30">
          <path className="intro-mark-outer" d="M15 1 29 15 15 29 1 15Z" pathLength={1} />
          <path className="intro-mark-mid" d="M15 7.5 22.5 15 15 22.5 7.5 15Z" />
          <path className="intro-mark-core" d="M15 12.5 17.5 15 15 17.5 12.5 15Z" />
        </svg>
        <p className="intro-brand font-display">
          {word("GUJ", 0.45)}&nbsp;{word("Patolas", 0.6, true)}
        </p>
        <p className="intro-kicker">{kicker}</p>
        <span className="intro-progress" />
      </div>
    </div>
  );
}
