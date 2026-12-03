"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useCart, type CartItem } from "./CartProvider";
import { usePrefs } from "@/components/prefs/PrefsProvider";

export function AddToCart({ product, showQty = false }: { product: Omit<CartItem, "quantity">; showQty?: boolean }) {
  const { add, setDrawerOpen } = useCart();
  const router = useRouter();
  const { t } = usePrefs();
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  if (product.maxStock <= 0) {
    return <button className="btn btn-outline w-full" disabled>{t("card.sold")}</button>;
  }

  return (
    <div className="flex flex-wrap items-stretch gap-3">
      {showQty && (
        <div className="flex h-[46px] items-center border border-ink/20 font-mono">
          <button type="button" className="h-full px-4 text-lg transition-colors hover:bg-ink hover:text-ivory" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label={t("product.qtyDec")}>−</button>
          <span className="w-8 text-center text-sm" aria-live="polite">{qty}</span>
          <button type="button" className="h-full px-4 text-lg transition-colors hover:bg-ink hover:text-ivory" onClick={() => setQty((q) => Math.min(product.maxStock, 10, q + 1))} aria-label={t("product.qtyInc")}>+</button>
        </div>
      )}
      <button
        type="button"
        className="btn btn-primary flex-1"
        onClick={() => {
          add(product, qty);
          setAdded(true);
          setDrawerOpen(true);
          setTimeout(() => setAdded(false), 1800);
        }}
      >
        {added ? t("product.added") : t("product.add")}
      </button>
      {showQty && (
        <button
          type="button"
          className="btn btn-gold w-full"
          onClick={() => {
            add(product, qty);
            router.push("/checkout");
          }}
        >
          {t("product.buyNow")}
        </button>
      )}
    </div>
  );
}
