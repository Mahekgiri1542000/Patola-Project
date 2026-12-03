import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { ProductImage } from "@/components/PatolaArt";
import { ProductCard } from "@/components/store/ProductCard";
import { AddToCart } from "@/components/cart/AddToCart";
import { StickyBuyBar } from "@/components/cart/StickyBuyBar";
import { Money } from "@/components/prefs/PrefsProvider";
import { couponDiscount, discountPct, parseImages } from "@/lib/format";
import { getPrefs, getT, localizeCategories, localizeCoupons, localizeProducts } from "@/lib/prefs";
import { formatMoney, type T } from "@/lib/i18n";

async function getProduct(slug: string) {
  const p = await prisma.product.findFirst({ where: { slug, active: true }, include: { category: true } });
  if (!p) return null;
  const [lp] = await localizeProducts([p]);
  const [category] = await localizeCategories([p.category]);
  return { ...lp, category };
}

/** Same wording as describeCoupon, in the visitor's language and currency. */
function couponLabel(c: { type: string; value: number; minSubtotal: number; maxDiscount: number | null }, t: T, fmt: (n: number) => string) {
  const parts = [c.type === "PERCENT" ? t("checkout.cpnPct", { n: c.value }) : t("checkout.cpnAmt", { amt: fmt(c.value) })];
  if (c.minSubtotal > 0) parts.push(t("checkout.cpnAbove", { amt: fmt(c.minSubtotal) }));
  if (c.type === "PERCENT" && c.maxDiscount) parts.push(t("checkout.cpnUpTo", { amt: fmt(c.maxDiscount) }));
  return parts.join(" ");
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getProduct((await params).slug);
  const t = await getT();
  return { title: p?.name ?? t("product.notFound"), description: p?.description.slice(0, 160) };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getProduct((await params).slug);
  if (!p) notFound();
  const t = await getT();
  const { cur } = await getPrefs();
  const fmt = (n: number) => formatMoney(n, cur);

  const images = parseImages(p.images);
  const off = discountPct(p.price, p.compareAtPrice);
  const related = await localizeProducts(await prisma.product.findMany({
    where: { categoryId: p.categoryId, active: true, NOT: { id: p.id } },
    take: 4,
    select: { id: true, name: true, slug: true, price: true, compareAtPrice: true, stock: true, weave: true, images: true },
  }));

  const specs = [[t("product.spec.weave"), p.weave && t(`weave.${p.weave}`, p.weave)], [t("product.spec.fabric"), p.fabric], [t("product.spec.colour"), p.color], [t("product.spec.sku"), p.sku]].filter(([, v]) => v);

  // Public coupons that can apply to this piece.
  const now = new Date();
  const offers = (
    await prisma.coupon.findMany({
      where: {
        active: true,
        showOnProduct: true,
        OR: [{ categoryId: null }, { categoryId: p.categoryId }],
        AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
      },
      orderBy: { createdAt: "desc" },
      take: 3,
    })
  ).filter((c) => c.usageLimit === null || c.usedCount < c.usageLimit);
  const localOffers = await localizeCoupons(offers);
  // "Pay {amt} with this code": split around the amount so it can be shown with <Money>.
  const [payBefore, payAfter = ""] = t("product.offerPay").split("{amt}");

  return (
    <div className="mx-auto max-w-[1600px] px-5 pb-10 pt-6 md:px-10" key={p.id}>
      <nav className="mb-8 flex items-center gap-2 font-mono text-[11px] tracking-[0.12em] text-muted uppercase" aria-label={t("product.breadcrumb")}>
        <Link href="/shop" className="link-line hover:text-ink">{t("foot.shop")}</Link>
        <span aria-hidden>/</span>
        <Link href={`/shop?category=${p.category.slug}`} className="link-line hover:text-ink">{p.category.name}</Link>
        <span aria-hidden>/</span>
        <span className="truncate text-ink">{p.name}</span>
      </nav>

      <div className="grid gap-10 lg:grid-cols-12 lg:gap-16">
        {/* Gallery */}
        <div className="grid gap-4 lg:col-span-7">
          <div className="aspect-[3/4] overflow-hidden bg-sand" data-img-reveal>
            <ProductImage src={images[0]} name={p.name} seed={p.slug} className="h-full w-full" />
          </div>
          {images.length > 1 && (
            <div className="grid grid-cols-2 gap-4">
              {images.slice(1).map((src) => (
                <div key={src} className="aspect-[3/4] overflow-hidden bg-sand" data-img-reveal>
                  <ProductImage src={src} name={p.name} seed={p.slug} className="h-full w-full" />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Details */}
        <div className="lg:col-span-5">
          <div className="space-y-8 lg:sticky lg:top-28">
            <div className="space-y-5">
              {p.weave && <p className="eyebrow" data-reveal>{t(`weave.${p.weave}`, p.weave)} · {p.category.name}</p>}
              <h1 className="text-[clamp(2.8rem,4.6vw,4.75rem)] leading-[0.95] tracking-[-0.025em]" data-split="load" key={p.name}>{p.name}</h1>
              <div className="flex flex-wrap items-baseline gap-4 font-mono" data-reveal>
                <Money inr={p.price} className="text-2xl" />
                {off > 0 && (
                  <>
                    <Money inr={p.compareAtPrice!} className="text-muted line-through" />
                    <span className="bg-marigold px-2 py-1 text-[11px] tracking-[0.1em] uppercase">{t("product.save", { n: off })}</span>
                  </>
                )}
              </div>
              <p className="text-xs text-muted" data-reveal>{t("product.taxes")}</p>
            </div>

            {localOffers.length > 0 && (
              <ul className="space-y-2 border border-dashed border-maroon/30 bg-paper p-4" data-reveal aria-label={t("product.offers")}>
                {localOffers.map((c) => {
                  const qualifies = p.price >= c.minSubtotal;
                  const best = p.price - couponDiscount(c, p.price);
                  return (
                    <li key={c.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                      <span className="bg-maroon px-2 py-0.5 font-mono text-[11px] tracking-[0.12em] text-ivory">{c.code}</span>
                      {/* Admin descriptions are free text with rupee amounts, so outside INR show the generated
                          wording, whose amounts follow the visitor's currency. */}
                      <span>
                        {cur === "INR" && c.description ? c.description : couponLabel(c, t, fmt)}
                        {cur !== "INR" && c.categoryId && <span className="text-muted"> · {p.category.name}</span>}
                      </span>
                      {qualifies && (
                        <span className="text-teal">
                          {payBefore}<Money inr={best} className="font-mono" />{payAfter}
                        </span>
                      )}
                    </li>
                  );
                })}
                <li className="pt-1 text-xs text-muted">{t("product.offerApply")}</li>
              </ul>
            )}

            <div id="buy-box" className="space-y-4 border-t border-ink/15 pt-8" data-reveal>
              <p className={`flex items-center gap-2.5 text-sm ${p.stock > 0 ? (p.stock <= 3 ? "text-rose" : "text-teal") : "text-muted"}`}>
                <span className={`h-1.5 w-1.5 rounded-full bg-current ${p.stock > 0 ? "animate-pulse" : ""}`} aria-hidden />
                {p.stock <= 0 ? t("card.sold") : p.stock <= 3 ? t("product.left", { n: p.stock }) : t("product.inStock")}
              </p>
              <AddToCart
                showQty
                product={{ productId: p.id, slug: p.slug, name: p.name, price: p.price, image: images[0], maxStock: p.stock }}
              />
            </div>

            {specs.length > 0 && (
              <dl className="grid grid-cols-2 border-t border-ink/15" data-reveal>
                {specs.map(([k, v]) => (
                  <div key={k} className="border-b border-ink/10 py-4 odd:pr-4">
                    <dt className="eyebrow">{k}</dt>
                    <dd className="mt-1 text-[15px]">{v}</dd>
                  </div>
                ))}
              </dl>
            )}

            <div className="divide-y divide-ink/15 border-y border-ink/15" data-reveal>
              {[
                [t("product.about"), p.description],
                [t("product.shipTitle"), t("product.shipBody")],
                [t("product.careTitle"), t("product.careBody")],
              ].map(([title, body], i) => (
                <details key={title} className="group/acc" open={i === 0}>
                  <summary className="flex cursor-pointer list-none items-center justify-between py-5 font-mono text-[11px] tracking-[0.14em] uppercase">
                    {title}
                    <span className="text-base transition-transform duration-500 group-open/acc:rotate-45">+</span>
                  </summary>
                  <p className="whitespace-pre-line pb-6 leading-relaxed text-ink/80">{body}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </div>

      <StickyBuyBar
        watch="buy-box"
        product={{ productId: p.id, slug: p.slug, name: p.name, price: p.price, image: images[0], maxStock: p.stock }}
      />

      {related.length > 0 && (
        <section className="mt-32">
          <div className="mb-12 flex items-end justify-between gap-6 border-b border-ink/15 pb-8">
            <h2 className="text-[clamp(2.4rem,5vw,4.5rem)]" data-split key={t("product.alsoLove1")}>
              {t("product.alsoLove1")} <span className="italic text-maroon">{t("product.alsoLove2")}</span>
            </h2>
            <Link href={`/shop?category=${p.category.slug}`} className="font-mono text-[11px] tracking-[0.14em] uppercase link-line" data-reveal>
              {t("product.more", { cat: p.category.name })}
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-x-5 gap-y-14 md:grid-cols-4">
            {related.map((r, i) => <ProductCard key={r.id} p={r} index={i} />)}
          </div>
        </section>
      )}
    </div>
  );
}
