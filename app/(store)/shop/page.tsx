import { prisma } from "@/lib/db";
import { ProductCard } from "@/components/store/ProductCard";
import { WEAVES } from "@/lib/format";
import { facetCounts, matches, parseFilters, sortProducts } from "@/lib/catalog";
import { getT, localizeCategories, localizeProducts } from "@/lib/prefs";
import { ShopFilters } from "./ShopFilters";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("shop.title") };
}

export default async function ShopPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const f = parseFilters(await searchParams);
  const t = await getT();

  // The handloom catalogue is small (hundreds of pieces), so filtering and facet counts run in memory.
  // For thousands of products, move `matches` into Prisma where-clauses and use groupBy for counts.
  const [all, rawCategories] = await Promise.all([
    prisma.product.findMany({
      where: { active: true },
      take: 1000,
      select: {
        id: true, name: true, slug: true, description: true, price: true, compareAtPrice: true, stock: true,
        weave: true, fabric: true, color: true, images: true, featured: true, createdAt: true, category: { select: { slug: true } },
      },
    }),
    prisma.category.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);

  // Admin-entered translations win; otherwise the built-in names for the original categories; otherwise English.
  const localized = await localizeCategories(rawCategories);
  const categories = localized.map((c, i) => {
    const raw = rawCategories[i];
    return {
      ...c,
      name: c.name !== raw.name ? c.name : t(`cat.${c.slug}`, c.name),
      description: c.description !== raw.description ? c.description : raw.description ? t(`catd.${c.slug}`, raw.description) : raw.description,
    };
  });

  // Filter and sort on the original (English) data, then translate only what is shown.
  const products = await localizeProducts(sortProducts(all.filter((p) => matches(p, f)), f.sort));
  const counts = facetCounts(all, f);
  const prices = all.map((p) => p.price);
  const bounds = {
    min: Math.floor(Math.min(0, ...prices) / 1000) * 1000,
    max: Math.ceil(Math.max(10000, ...prices) / 10000) * 10000,
  };
  const weaves = [...new Set([...WEAVES, ...all.flatMap((p) => (p.weave ? [p.weave] : []))])];
  const fabrics = [...new Set(all.flatMap((p) => (p.fabric ? [p.fabric] : [])))].sort();
  // Fabric names are product data; use any translation an admin entered for a product with that fabric.
  const localAll = await localizeProducts(all.map(({ id, fabric }) => ({ id, fabric })));
  const fabricLabel = new Map(all.map((p, i) => [p.fabric, localAll[i].fabric]).filter(([en, tr]) => en && tr && en !== tr) as [string, string][]);

  const single = f.category.length === 1 ? categories.find((c) => c.slug === f.category[0]) : undefined;
  const [resBefore, resAfter = ""] = t("shop.resultsFor").split("{q}");
  const heading = f.q ? t("shop.resultsFor", { q: f.q }) : single?.name ?? `${t("shop.allPieces1")} ${t("shop.allPieces2")}`;

  return (
    <div className="mx-auto max-w-[1600px] px-5 pb-12 pt-10 md:px-10">
      <div className="mb-10 border-b border-ink/15 pb-10">
        <p className="eyebrow mb-5" data-reveal>{f.q ? t("shop.eyebrow.search") : single ? t("shop.eyebrow.collection") : t("shop.eyebrow.shop")}</p>
        <h1 key={`${f.q ?? single?.slug ?? "all"}:${heading}`} className="text-[clamp(3rem,8vw,8.5rem)] leading-[0.88] tracking-[-0.03em]" data-split="load">
          {f.q ? <>{resBefore}<span className="italic text-maroon">“{f.q}”</span>{resAfter}</> : single?.name ?? <>{t("shop.allPieces1")} <span className="italic">{t("shop.allPieces2")}</span></>}
        </h1>
        {single?.description && <p className="mt-6 max-w-2xl text-muted" data-reveal>{single.description}</p>}
      </div>

      <ShopFilters
        filters={f}
        counts={counts}
        total={products.length}
        bounds={bounds}
        categories={categories.map((c) => ({ value: c.slug, label: c.name }))}
        weaves={weaves.map((w) => ({ value: w, label: t(`weave.${w}`, w) }))}
        fabrics={fabrics.map((x) => ({ value: x, label: fabricLabel.get(x) ?? x }))}
        empty={products.length === 0}
      >
        {products.map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}
      </ShopFilters>
    </div>
  );
}
