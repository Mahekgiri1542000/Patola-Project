"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { usePrefs } from "@/components/prefs/PrefsProvider";
import { HeartIcon, useWishlist, type WishItem } from "./Wishlist";

/*
  The buttons over a product card's picture: a wishlist heart (top right) and a quick "Add to bag"
  that slides up on hover. On touch screens there is no hover, so both stay visible.
  Pieces that need a choice first (grouped pages, sold out) get a link to the product instead.
*/
export function CardActions({ item, productId, stock, canQuickAdd }: { item: WishItem; productId: string; stock: number; canQuickAdd: boolean }) {
  const { t } = usePrefs();
  const { add, setDrawerOpen } = useCart();
  const { has, toggle } = useWishlist();
  const [added, setAdded] = useState(false);
  const saved = has(item.slug);

  const bar =
    "absolute inset-x-3 bottom-3 z-10 flex h-11 items-center justify-center gap-2 bg-ivory/95 text-[13px] font-medium tracking-[0.08em] text-ink uppercase backdrop-blur transition-[transform,background-color,color] duration-500 ease-[var(--ease-out-expo)] hover:bg-ink hover:text-ivory [@media(hover:hover)]:translate-y-[140%] [@media(hover:hover)]:group-hover:translate-y-0 [@media(hover:hover)]:group-focus-within:translate-y-0";

  return (
    <>
      <button
        type="button"
        onClick={() => toggle(item)}
        aria-pressed={saved}
        aria-label={`${saved ? t("card.unwish") : t("card.wish")}: ${item.name}`}
        className={`absolute right-3 top-3 z-10 grid h-10 w-10 place-items-center rounded-full bg-ivory/90 shadow-sm backdrop-blur transition-[color,transform] duration-300 hover:scale-110 ${saved ? "text-maroon" : "text-ink/70 hover:text-maroon"}`}
      >
        <HeartIcon filled={saved} />
      </button>

      {canQuickAdd && stock > 0 ? (
        <button
          type="button"
          className={bar}
          onClick={() => {
            add({ productId, slug: item.slug, name: item.name, price: item.price, image: item.image, maxStock: stock });
            setAdded(true);
            setDrawerOpen(true);
            setTimeout(() => setAdded(false), 1800);
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
            <path d="M5 8h14l-1 12H6L5 8Z" />
            <path d="M9 8V6a3 3 0 0 1 6 0v2" />
          </svg>
          {added ? t("card.added") : t("card.add")}
        </button>
      ) : (
        <Link href={`/product/${item.slug}`} className={bar} tabIndex={-1}>
          {stock > 0 ? t("card.options") : t("card.quick")}
        </Link>
      )}
    </>
  );
}
