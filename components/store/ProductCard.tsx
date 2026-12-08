import Link from "next/link";
import { PatolaArt, ProductImage } from "@/components/PatolaArt";
import { discountPct, parseImages } from "@/lib/format";
import { Money, Tx } from "@/components/prefs/PrefsProvider";
import { CardActions } from "./CardActions";

export type CardProduct = {
  id: string;
  name: string;
  slug: string;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  weave: string | null;
  images: string;
  type?: string; // GROUPED shows "from" the cheapest; BUNDLE gets a "Set" tag
  color?: string | null; // colours the drawn placeholder (until there is a photo)
  fabric?: string | null; // shown in the small note under the name
};

/*
  Product card: a second picture on hover (the next photo, or the reverse of the drawn pattern),
  a wishlist heart, a quick "Add to bag", and a fabric + dispatch note under the price.
  The picture and the name are separate links, so the buttons are not nested inside a link.
*/
export function ProductCard({ p, index = 0, className = "" }: { p: CardProduct; index?: number; className?: string }) {
  const imgs = parseImages(p.images);
  const off = discountPct(p.price, p.compareAtPrice);
  const soldOut = p.stock <= 0;
  const href = `/product/${p.slug}`;

  return (
    <div className={`group relative text-center ${className}`} data-reveal data-delay={String((index % 4) * 0.08)}>
      <div className="relative aspect-[4/5] overflow-hidden bg-sand">
        <Link href={href} className="absolute inset-0 block" aria-label={p.name} tabIndex={-1}>
          <ProductImage
            src={imgs[0]}
            name={p.name}
            seed={p.slug}
            color={p.color}
            className={`h-full w-full transition-transform duration-[1.2s] ease-[var(--ease-out-expo)] group-hover:scale-[1.05] ${soldOut ? "opacity-70 grayscale-[0.5]" : ""}`}
          />
          {imgs[1] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imgs[1]} alt="" className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-700 group-hover:opacity-100" loading="lazy" />
          ) : (
            !imgs[0] && (
              <PatolaArt
                seed={`${p.slug}-reverse`}
                colors={p.color ?? `${p.slug} ${p.name}`}
                alt
                label=""
                className="absolute inset-0 h-full w-full opacity-0 transition-opacity duration-700 group-hover:opacity-100"
              />
            )
          )}
        </Link>

        {(soldOut || off > 0) && (
          <span className={`pointer-events-none absolute left-3 top-3 z-10 px-2 py-1 text-[12px] tracking-[0.08em] uppercase ${soldOut ? "bg-ivory text-ink" : "bg-maroon text-ivory"}`}>
            {soldOut ? <Tx k="card.sold" /> : <><Tx k="card.save" /> {off}%</>}
          </span>
        )}

        <CardActions
          item={{ slug: p.slug, name: p.name, price: p.price, image: imgs[0], color: p.color, weave: p.weave }}
          productId={p.id}
          stock={p.stock}
          canQuickAdd={p.type !== "GROUPED"}
        />
      </div>

      <Link href={href} className="mt-4 block space-y-1.5 px-2">
        {p.weave && <p className="text-[12px] tracking-[0.14em] text-muted uppercase"><Tx k={`weave.${p.weave}`} /></p>}
        <h3 className="font-sans text-[16px] leading-snug text-maroon transition-colors group-hover:text-ink">{p.name}</h3>
        <p className="text-[15px] text-ink/80">
          {p.type === "GROUPED" && <><Tx k="card.from" /> </>}
          <Money inr={p.price} />
          {p.type === "BUNDLE" && <span className="ml-2 rounded-full border border-maroon/30 px-2 py-0.5 text-[12px] tracking-[0.08em] text-maroon uppercase"><Tx k="card.bundle" /></span>}
          {off > 0 && <Money inr={p.compareAtPrice!} className="ml-2 text-[13px] text-muted line-through" />}
        </p>
        {!soldOut && (
          <p className="text-[13px] text-teal">
            {p.fabric && <>{p.fabric} · </>}
            <Tx k="card.dispatch" />
          </p>
        )}
        {/* The two promises that matter most when buying handloom online, right by the price */}
        <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[12px] text-muted">
          <span className="inline-flex items-center gap-1">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="text-teal"><path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3Z" /><path d="m9 12 2 2 4-4" /></svg>
            <Tx k="trust.cert" />
          </span>
          <span className="inline-flex items-center gap-1">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="text-teal"><path d="M4 10h11a5 5 0 0 1 0 10h-3" /><path d="M8 6 4 10l4 4" /></svg>
            <Tx k="trust.returns" />
          </span>
        </p>
      </Link>
    </div>
  );
}
