"use client";

import Link from "next/link";
import { ProductImage } from "@/components/PatolaArt";
import { Money, usePrefs } from "@/components/prefs/PrefsProvider";
import { HeartIcon, useWishlist } from "@/components/store/Wishlist";

/* The pieces saved with the heart on product cards (kept in this browser). */
export function WishlistView() {
  const { t } = usePrefs();
  const { list, toggle } = useWishlist();

  if (list.length === 0) {
    return (
      <div className="mx-auto max-w-md text-center">
        <span className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-full bg-maroon-soft text-maroon"><HeartIcon size={26} /></span>
        <p className="text-muted">{t("wish.empty")}</p>
        <Link href="/shop" className="btn btn-primary mt-8">{t("wish.browse")}</Link>
      </div>
    );
  }

  return (
    <ul className="grid grid-cols-2 gap-x-5 gap-y-12 md:grid-cols-4 md:gap-x-8">
      {list.map((p) => (
        <li key={p.slug} className="group relative text-center">
          <Link href={`/product/${p.slug}`} className="block">
            <span className="block aspect-[4/5] overflow-hidden bg-sand">
              <ProductImage src={p.image} name={p.name} seed={p.slug} color={p.color} className="h-full w-full transition-transform duration-700 group-hover:scale-105" />
            </span>
            <span className="mt-4 block text-[16px] leading-snug text-maroon">{p.name}</span>
            <Money inr={p.price} className="mt-1 block text-[15px] text-ink/80" />
          </Link>
          <button
            type="button"
            onClick={() => toggle(p)}
            aria-label={`${t("card.unwish")}: ${p.name}`}
            className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-ivory/90 text-maroon shadow-sm transition-transform hover:scale-110"
          >
            <HeartIcon filled />
          </button>
        </li>
      ))}
    </ul>
  );
}
