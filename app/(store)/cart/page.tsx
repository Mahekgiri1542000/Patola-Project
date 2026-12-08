"use client";

import Link from "next/link";
import { useCart } from "@/components/cart/CartProvider";
import { ProductImage } from "@/components/PatolaArt";
import { usePrefs } from "@/components/prefs/PrefsProvider";
import { useEffect, useState } from "react";
import { quoteOffers, type OfferQuote } from "../checkout/actions";

export default function CartPage() {
  const { items, subtotal, setQty, remove, ready } = useCart();
  const { t, money, cur } = usePrefs();
  // Automatic offer (BOGO, quantity, spend & save) for this bag, from the server.
  const [offer, setOffer] = useState<OfferQuote | null>(null);
  const bagKey = JSON.stringify(items.map((i) => [i.productId, i.quantity]));
  useEffect(() => {
    if (!ready || !items.length) return setOffer(null);
    let live = true;
    quoteOffers(items.map((i) => ({ productId: i.productId, quantity: i.quantity }))).then((q) => live && setOffer(q)).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bagKey, ready]);
  const offerOff = offer ? Math.min(offer.discount, subtotal) : 0;

  if (!ready) return <div className="mx-auto min-h-[50vh] max-w-6xl px-5 py-20" />;

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-32 text-center">
        <p className="eyebrow mb-6" data-reveal>{t("bag.title")}</p>
        <h1 key={t("cart.empty1")} className="text-[clamp(3rem,7vw,6rem)] leading-[0.9]" data-split="load">
          {t("cart.empty1")} <span className="italic text-maroon">{t("cart.empty2")}</span>
        </h1>
        <p className="mx-auto mt-6 max-w-sm text-muted" data-reveal data-delay="0.3">{t("cart.emptySub")}</p>
        <Link href="/shop" className="btn btn-primary mt-10" data-magnetic>{t("bag.explore")}</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1400px] px-5 pb-12 pt-10 md:px-10">
      <div className="mb-12 flex items-end justify-between border-b border-ink/15 pb-8">
        <h1 key={t("cart.title1")} className="text-[clamp(3rem,7vw,6.5rem)] leading-[0.9]" data-split="load">
          {t("cart.title1")} <span className="italic">{t("cart.title2")}</span>
        </h1>
        <p className="font-mono text-[13px] tracking-[0.12em] text-muted uppercase">
          {t("cart.items", { n: String(items.reduce((n, i) => n + i.quantity, 0)).padStart(2, "0") })}
        </p>
      </div>
      <div className="grid gap-14 lg:grid-cols-[1fr_400px]">
        <ul className="divide-y divide-ink/10">
          {items.map((i) => (
            <li key={i.productId} className="flex gap-6 py-6 first:pt-0">
              <Link href={`/product/${i.slug}`} className="h-40 w-30 shrink-0 overflow-hidden bg-sand" data-cursor="view">
                <ProductImage src={i.image} name={i.name} seed={i.slug} className="h-full w-full transition-transform duration-700 hover:scale-105" />
              </Link>
              <div className="flex flex-1 flex-col">
                <div className="flex items-start justify-between gap-4">
                  <Link href={`/product/${i.slug}`} className="font-display text-2xl leading-tight hover:text-maroon">{i.name}</Link>
                  <p className="font-mono text-sm">{money(i.price * i.quantity)}</p>
                </div>
                <p className="mt-1 font-mono text-xs text-muted">{t("cart.each", { price: money(i.price) })}</p>
                <div className="mt-auto flex items-center justify-between">
                  <div className="flex h-10 items-center border border-ink/20 font-mono text-sm">
                    <button className="h-full px-3.5 transition-colors hover:bg-ink hover:text-ivory" onClick={() => setQty(i.productId, i.quantity - 1)} aria-label={t("cart.dec")}>−</button>
                    <span className="w-7 text-center">{i.quantity}</span>
                    <button className="h-full px-3.5 transition-colors hover:bg-ink hover:text-ivory" onClick={() => setQty(i.productId, i.quantity + 1)} aria-label={t("cart.inc")}>+</button>
                  </div>
                  <button className="font-mono text-[13px] tracking-[0.12em] text-muted uppercase link-line hover:text-maroon" onClick={() => remove(i.productId)}>
                    {t("bag.remove")}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <aside className="h-fit space-y-5 bg-paper p-8 lg:sticky lg:top-28">
          <h2 className="text-3xl">{t("cart.summary")}</h2>
          <div className="space-y-3 border-t border-ink/15 pt-5 text-sm">
            <div className="flex justify-between"><span className="text-muted">{t("bag.subtotal")}</span><span className="font-mono">{money(subtotal)}</span></div>
            {offerOff > 0 && (
              <div className="flex justify-between gap-3"><span className="text-muted">{t("checkout.offerLine", { name: offer?.label ?? "" })}</span><span className="shrink-0 font-mono text-teal">−{money(offerOff)}</span></div>
            )}
            <div className="flex justify-between"><span className="text-muted">{t("cart.shipping")}</span><span className="text-right text-xs text-muted">{t("cart.shipCalc")}</span></div>
          </div>
          <div className="flex items-baseline justify-between border-t border-ink/15 pt-5">
            <span className="text-lg">{t("cart.total")}</span>
            <span className="font-mono text-xl">{money(subtotal - offerOff)}</span>
          </div>
          <Link href="/checkout" className="btn btn-primary w-full">{t("cart.checkout")}</Link>
          <p className="text-center text-xs text-muted">
            {t("cart.recheck")}
            {cur !== "INR" && <> {t("bag.inrNote")}</>}
          </p>
        </aside>
      </div>
    </div>
  );
}
