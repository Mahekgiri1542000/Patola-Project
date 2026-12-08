"use client";

import { useCallback, useEffect, useState } from "react";

/*
  Wishlist kept in this browser (localStorage), so it works without an account.
  Each entry carries what the wishlist page needs to draw a card, so that page needs no extra request.
*/
export type WishItem = { slug: string; name: string; price: number; image?: string; color?: string | null; weave?: string | null };

const KEY = "gp_wish_v1";
const EVENT = "gp-wish";

export function readWish(): WishItem[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function writeWish(list: WishItem[]) {
  localStorage.setItem(KEY, JSON.stringify(list.slice(0, 100)));
  dispatchEvent(new Event(EVENT));
}

/** The saved list, kept in step across every card, the header and other tabs. */
export function useWishlist() {
  const [list, setList] = useState<WishItem[]>([]);
  useEffect(() => {
    const sync = () => setList(readWish());
    sync();
    addEventListener(EVENT, sync);
    const onStorage = (e: StorageEvent) => e.key === KEY && sync();
    addEventListener("storage", onStorage);
    return () => {
      removeEventListener(EVENT, sync);
      removeEventListener("storage", onStorage);
    };
  }, []);
  const has = useCallback((slug: string) => list.some((i) => i.slug === slug), [list]);
  const toggle = useCallback((item: WishItem) => {
    const now = readWish();
    writeWish(now.some((i) => i.slug === item.slug) ? now.filter((i) => i.slug !== item.slug) : [item, ...now]);
  }, []);
  return { list, has, toggle };
}

export function HeartIcon({ filled, size = 18 }: { filled?: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden>
      <path d="M12 20.5s-7.5-4.6-9.2-9.4C1.6 7.6 3.8 4 7.4 4c2 0 3.6 1.1 4.6 2.7C13 5.1 14.6 4 16.6 4c3.6 0 5.8 3.6 4.6 7.1-1.7 4.8-9.2 9.4-9.2 9.4Z" />
    </svg>
  );
}
