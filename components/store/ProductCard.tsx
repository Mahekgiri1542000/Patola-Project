import Link from "next/link";
import { ProductImage } from "@/components/PatolaArt";
import { discountPct, parseImages } from "@/lib/format";
import { Money, Tx } from "@/components/prefs/PrefsProvider";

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
};

export function ProductCard({ p, index = 0, className = "" }: { p: CardProduct; index?: number; className?: string }) {
  const imgs = parseImages(p.images);
  const off = discountPct(p.price, p.compareAtPrice);
  const soldOut = p.stock <= 0;

  return (
    <Link href={`/product/${p.slug}`} className={`group block text-center ${className}`} data-reveal data-delay={String((index % 4) * 0.08)}>
      <div className="relative aspect-[4/5] overflow-hidden bg-sand">
        <ProductImage
          src={imgs[0]}
          name={p.name} seed={p.slug}
          className={`h-full w-full transition-transform duration-[1.2s] ease-[var(--ease-out-expo)] group-hover:scale-[1.05] ${soldOut ? "opacity-70 grayscale-[0.5]" : ""}`}
        />
        {imgs[1] && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imgs[1]} alt="" className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-700 group-hover:opacity-100" loading="lazy" />
        )}

        {(soldOut || off > 0) && (
          <span className={`absolute left-3 top-3 px-2 py-1 text-[10px] tracking-[0.12em] uppercase ${soldOut ? "bg-ivory text-ink" : "bg-maroon text-ivory"}`}>
            {soldOut ? <Tx k="card.sold" /> : <><Tx k="card.save" /> {off}%</>}
          </span>
        )}

        <span className="absolute inset-x-3 bottom-3 translate-y-[140%] bg-ivory/95 py-2.5 text-[11px] tracking-[0.16em] text-ink uppercase transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:translate-y-0">
          <Tx k="card.quick" />
        </span>
      </div>

      <div className="mt-4 space-y-1.5 px-2">
        {p.weave && <p className="text-[10.5px] tracking-[0.16em] text-muted uppercase"><Tx k={`weave.${p.weave}`} /></p>}
        <h3 className="font-sans text-[15px] leading-snug tracking-[0.01em] text-maroon transition-colors group-hover:text-ink">{p.name}</h3>
        <p className="text-sm text-muted">
          {p.type === "GROUPED" && <><Tx k="card.from" /> </>}
          <Money inr={p.price} />
          {p.type === "BUNDLE" && <span className="ml-2 rounded-full border border-maroon/30 px-2 py-0.5 text-[10px] tracking-[0.12em] text-maroon uppercase"><Tx k="card.bundle" /></span>}
          {off > 0 && <Money inr={p.compareAtPrice!} className="ml-2 text-xs line-through opacity-70" />}
        </p>
      </div>
    </Link>
  );
}
