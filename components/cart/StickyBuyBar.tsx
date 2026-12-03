"use client";

import { useEffect, useState } from "react";
import { useCart, type CartItem } from "./CartProvider";
import { Money, usePrefs } from "@/components/prefs/PrefsProvider";

// Phones and tablets: once the main "Add to bag" box scrolls away,
// a slim bar with the price and the button stays at the bottom of the screen.
export function StickyBuyBar({ product, watch }: { product: Omit<CartItem, "quantity">; watch: string }) {
  const { add, setDrawerOpen } = useCart();
  const [show, setShow] = useState(false);
  const { t } = usePrefs();

  useEffect(() => {
    const target = document.getElementById(watch);
    if (!target) return;
    const io = new IntersectionObserver(([e]) => setShow(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(target);
    return () => io.disconnect();
  }, [watch]);

  const soldOut = product.maxStock <= 0;

  return (
    <div
      className={`fixed inset-x-0 bottom-0 z-30 border-t border-ink/10 bg-ivory/95 px-4 py-3 backdrop-blur-xl transition-transform duration-500 ease-[var(--ease-out-expo)] lg:hidden ${
        show ? "translate-y-0" : "translate-y-full"
      }`}
      aria-hidden={!show}
    >
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg leading-tight">{product.name}</p>
          <p className="font-mono text-xs text-muted"><Money inr={product.price} /></p>
        </div>
        <button
          type="button"
          className="btn btn-primary shrink-0"
          disabled={soldOut}
          tabIndex={show ? 0 : -1}
          onClick={() => {
            add(product, 1);
            setDrawerOpen(true);
          }}
        >
          {soldOut ? t("card.sold") : t("product.add")}
        </button>
      </div>
    </div>
  );
}
