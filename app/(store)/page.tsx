import Link from "next/link";
import { prisma } from "@/lib/db";
import { getT, localizeCategories, localizeProducts } from "@/lib/prefs";
import type { DictKey } from "@/lib/i18n";
import { PatolaArt, paletteFromText } from "@/components/PatolaArt";
import { Money } from "@/components/prefs/PrefsProvider";
import { ProductCard } from "@/components/store/ProductCard";
import { cookies } from "next/headers";
import { LoomCanvas } from "@/components/three/LoomCanvas";
import { VelocityMarquee } from "@/components/motion/VelocityMarquee";
import { Intro } from "@/components/store/Intro";
import { INTRO_COOKIE, INTRO_SECONDS } from "@/components/store/intro-config";

const cardSelect = { id: true, name: true, slug: true, price: true, compareAtPrice: true, stock: true, weave: true, images: true, type: true, color: true, fabric: true };

const FEATURES: [DictKey, React.ReactNode][] = [
  ["feat.hand", <path key="h" d="M7 11V6a1.5 1.5 0 0 1 3 0v4M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V12M16 9.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-2.7L3.6 14a1.5 1.5 0 0 1 2.5-1.7L7 13.5" />],
  ["feat.silk", <><path key="a" d="M4 20c4-1 6-5 6-9s2-7 6-7" /><path key="b" d="M8 20c4-1 6-5 6-9s2-7 6-7" /></>],
  ["feat.dye", <path key="d" d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z" />],
  ["feat.breathe", <><path key="a" d="M3 8h11a3 3 0 1 0-3-3" /><path key="b" d="M3 12h15a3 3 0 1 1-3 3" /><path key="c" d="M3 16h8" /></>],
  ["feat.sustain", <><path key="a" d="M5 21c0-9 5-15 15-16-1 10-7 15-15 16Z" /><path key="b" d="M5 21 14 12" /></>],
];

// [label key, search term, PatolaArt palette]
const SWATCHES: [DictKey, string, number][] = [
  ["clr.maroon", "Maroon", 0],
  ["clr.peacock", "Peacock", 1],
  ["clr.black", "Black", 2],
  ["clr.indigo", "Indigo", 3],
  ["clr.rani", "Rani", 4],
  ["clr.mehendi", "Mehendi", 5],
];

// Column span of the "on the loom" card after 1 or 2 pieces in a collection row (3 columns from lg up).
const LOOM_SPAN = ["", "sm:col-span-1 lg:col-span-2", "sm:col-span-2 lg:col-span-1"];

const QUOTES: [DictKey, string, string][] = [
  ["rev1", "Riya", "Mumbai"],
  ["rev2", "Anjali", "Bengaluru"],
  ["rev3", "Hetal", "Ahmedabad"],
];

function SectionHead({ eyebrow, title, sub }: { eyebrow?: string; title: string; sub?: string }) {
  return (
    <div className="mx-auto mb-12 max-w-2xl text-center md:mb-14">
      {eyebrow && <p className="eyebrow mb-3" data-reveal>{eyebrow}</p>}
      <h2 key={title} className="section-title" data-split>{title}</h2>
      <span className="mx-auto mt-5 block h-px w-14 bg-maroon/40" data-draw aria-hidden />
      {sub && <p className="mt-5 text-muted" data-reveal>{sub}</p>}
    </div>
  );
}

export default async function HomePage() {
  const t = await getT();
  // The opening curtain plays once per browser session; the hero waits for it.
  const intro = !(await cookies()).get(INTRO_COOKIE);
  const base = intro ? INTRO_SECONDS : 0;
  const d = (n: number) => String(+(base + n).toFixed(2));
  const raw = await prisma.category.findMany({
    orderBy: { sortOrder: "asc" },
    include: {
      products: { where: { active: true }, take: 3, orderBy: { createdAt: "desc" }, select: cardSelect },
      _count: { select: { products: { where: { active: true } } } },
    },
  });
  // Lowest price per collection, for the "from" figure beside each row
  const mins = await prisma.product.groupBy({ by: ["categoryId"], where: { active: true }, _min: { price: true } });
  const fromPrice = new Map(mins.map((m) => [m.categoryId, m._min.price ?? 0]));
  // Admin-entered translations win; otherwise the built-in names for the original categories; otherwise English.
  const categories = await Promise.all(
    (await localizeCategories(raw)).map(async (c) => ({ ...c, products: await localizeProducts(c.products) })),
  );
  const translated = new Set(categories.filter((c, i) => c.name !== raw[i].name).map((c) => c.id));
  const cat = (c: { id: string; slug: string; name: string }) => (translated.has(c.id) ? c.name : t(`cat.${c.slug}`, c.name));
  const catDesc = (c: { id: string; slug: string; description: string | null }, i: number) =>
    c.description !== raw[i].description ? c.description ?? "" : t(`catd.${c.slug}`, c.description ?? "");

  return (
    <>
      {intro && <Intro kicker={t("hero.kicker")} />}

      {/* ── Hero: live silk + framed panel ────────────────────── */}
      <section className="relative grid bg-ink md:min-h-[min(calc(100svh-112px),860px)] md:grid-cols-2">
        <div className="relative h-[56svh] min-h-[380px] touch-pan-y overflow-hidden md:h-auto">
          <LoomCanvas
            className="absolute inset-0"
            fallback={<PatolaArt seed="hero-one" palette={0} className="absolute inset-0 h-full w-full" />}
          />
          {/* Mouse users get "move your cursor"; phones and tablets (no hover) get "touch and drag" */}
          <p className="pointer-events-none absolute bottom-5 left-5 flex items-center gap-2 text-[12px] tracking-[0.14em] text-ivory/70 uppercase" data-reveal data-delay={d(1.1)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden className="hero-hint-icon">
              <path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-1a1.5 1.5 0 0 1 3 0v4.5a6.5 6.5 0 0 1-6.5 6.5h-.6a6 6 0 0 1-4.9-2.6L4 13.6a1.5 1.5 0 0 1 2.4-1.8L9 14" />
            </svg>
            <span className="[@media(hover:none)]:hidden">{t("hero.hint")}</span>
            <span className="hidden [@media(hover:none)]:inline">{t("hero.hintTouch")}</span>
          </p>
        </div>

        <div className="relative flex overflow-hidden bg-maroon-dark p-5 text-ivory md:p-8">
          <div className="relative flex w-full items-center justify-center px-6 py-12 md:px-12 md:py-8">
            {/* The frame draws itself in, then a saffron diamond settles on each corner */}
            {(["t", "r", "b", "l"] as const).map((e, i) => (
              <span key={e} className={`hero-edge hero-edge-${e}`} style={{ animationDelay: `${base + 0.05 + i * 0.12}s` }} aria-hidden />
            ))}
            {[["left-0 top-0", 0], ["right-0 top-0", 1], ["right-0 bottom-0", 2], ["left-0 bottom-0", 3]].map(([pos, i]) => (
              <span key={pos} className={`hero-corner ${pos}`} style={{ animationDelay: `${base + 0.7 + (i as number) * 0.08}s` }} aria-hidden />
            ))}

            <div className="flex flex-col items-center gap-5 text-center" data-scroll-out="0.3">
              <svg width="48" height="48" viewBox="0 0 44 44" aria-hidden data-reveal data-delay={d(0)}>
                <g className="hero-orbit">
                  <path d="M22 1 43 22 22 43 1 22Z" fill="none" stroke="var(--color-marigold)" strokeWidth="0.6" strokeDasharray="1.5 2.5" />
                </g>
                <g transform="translate(7 7)">
                  <path d="M15 1 29 15 15 29 1 15Z" fill="none" stroke="currentColor" strokeWidth="1" />
                  <path d="M15 7.5 22.5 15 15 22.5 7.5 15Z" fill="var(--color-marigold)" />
                  <path d="M15 12.5 17.5 15 15 17.5 12.5 15Z" fill="currentColor" />
                </g>
              </svg>
              <p className="text-[13px] tracking-[0.22em] text-marigold uppercase" data-reveal data-delay={d(0.1)}>{t("hero.kicker")}</p>
              {/* key: remount on language change so the line-split animation re-measures */}
              <h1 key={t("hero.t1")} className="max-w-[12ch] text-[clamp(2.75rem,4.4vw,4.25rem)] leading-[0.98] tracking-[-0.02em]" data-split="load" data-delay={d(0)}>
                {t("hero.t1")} <span className="italic text-marigold">{t("hero.t2")}</span>
              </h1>
              <p className="max-w-md text-[16px] leading-relaxed text-ivory/80" data-reveal data-delay={d(0.5)}>{t("hero.sub")}</p>
              <div className="flex flex-wrap justify-center gap-3" data-reveal data-delay={d(0.65)}>
                <Link href="/shop?category=patola-sarees" className="btn btn-light" data-magnetic>{t("hero.cta1")}</Link>
                <Link href="/shop" className="btn btn-ghost-light" data-magnetic>{t("hero.cta2")}</Link>
              </div>
            </div>
          </div>
        </div>

        <a
          href="#collections"
          className="absolute bottom-0 left-1/2 z-10 grid h-12 w-12 -translate-x-1/2 translate-y-1/2 place-items-center rounded-full bg-ivory text-ink shadow-md transition-transform hover:translate-y-[60%]"
          aria-label={t("col.title")}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
        </a>
      </section>

      {/* ── Craft words that run faster as you scroll ─────────── */}
      {/* A woven band: ikat borders, the five craft words (each with its icon), and the shop's promises running the other way */}
      <div className="bg-ivory text-maroon">
        <div className="ikat-band opacity-80" aria-hidden />
        <div className="space-y-4 pb-9 pt-14 md:pt-16">
          <VelocityMarquee
            items={FEATURES.map(([k, icon]) => ({
              text: t(k),
              icon: <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{icon}</svg>,
            }))}
            alternate={["", "italic text-teal"]}
            className="font-display text-[clamp(1.75rem,3.2vw,2.75rem)] leading-[1.2]"
          />
          <VelocityMarquee
            // Repeated: one copy of four short lines is narrower than a wide screen, which left a gap at the right
            items={Array.from({ length: 3 }, () => ["ann.ship", "ann.dispatch", "ann.silk", "ann.returns"] as DictKey[]).flat().map((k) => ({ text: t(k) }))}
            reverse
            speed={0.03}
            className="text-[13px] tracking-[0.18em] text-muted uppercase"
          />
        </div>
        <div className="ikat-band opacity-80" aria-hidden />
      </div>

      {/* ── Collections ───────────────────────────────────────── */}
      <section id="collections" className="mx-auto max-w-[1400px] scroll-mt-28 px-5 pb-20 pt-24 md:px-8 md:pt-28">
        <SectionHead eyebrow={t("col.eyebrow")} title={t("col.title")} />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-[repeat(auto-fit,minmax(200px,1fr))]">
          {categories.map((c, i) => (
            <Link key={c.id} href={`/shop?category=${c.slug}`} className="group relative block overflow-hidden" data-reveal data-delay={String(i * 0.06)}>
              <PatolaArt seed={c.slug} className="aspect-[3/4] w-full transition-transform duration-[1.2s] ease-[var(--ease-out-expo)] group-hover:scale-105" />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/85 via-ink/45 to-transparent px-4 pb-5 pt-16 text-left text-ivory">
                <span className="block font-display text-[clamp(1.35rem,1.9vw,1.75rem)] leading-tight">{cat(c)}</span>
                <span className="mt-1.5 flex items-center justify-between text-[13px] tracking-[0.06em] text-ivory/85">
                  {c._count.products === 1 ? t("col.one") : t("col.count", { n: c._count.products })}
                  <span aria-hidden className="transition-transform duration-500 group-hover:translate-x-1">→</span>
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* ── Craft story: image | text ─────────────────────────── */}
      <section className="grid border-y border-line bg-paper md:grid-cols-2">
        <div className="relative min-h-[360px] overflow-hidden md:min-h-[560px]" data-img-reveal>
          <PatolaArt seed="story-main" palette={0} className="absolute inset-0 h-full w-full" />
        </div>
        <div className="flex items-center px-6 py-16 md:px-16 lg:px-24">
          <div className="max-w-lg space-y-6">
            <p className="text-[13px] tracking-[0.18em] text-muted uppercase" data-reveal>{t("story.eyebrow")}</p>
            <h2 className="section-title !text-[clamp(1.6rem,2.6vw,2.4rem)]" data-reveal>{t("story.title")}</h2>
            <p className="leading-relaxed text-ink/80" data-reveal>{t("story.p1")}</p>
            <p className="leading-relaxed text-ink/80" data-reveal>{t("story.p2")}</p>
            <dl className="grid grid-cols-3 gap-4 border-t border-line pt-6" data-reveal>
              {([
                [40, "+", "story.s1"],
                [6, t("story.mo"), "story.s2"],
                [100, "%", "story.s3"],
              ] as [number, string, string][]).map(([n, suffix, label]) => (
                <div key={label}>
                  <dd className="font-display text-4xl text-maroon" data-count={n} data-suffix={suffix}>{n}{suffix}</dd>
                  <dt className="mt-1 text-[13px] tracking-[0.08em] text-muted uppercase">{t(label)}</dt>
                </div>
              ))}
            </dl>
            <Link href="/shop?weave=Double+Ikat" className="btn btn-primary" data-reveal>{t("story.cta")}</Link>
          </div>
        </div>
      </section>

      {/* ── Features ─────────────────────────────────────────── */}
      <section className="border-b border-line">
        <ul className="mx-auto grid max-w-[1200px] grid-cols-2 gap-y-10 px-5 py-14 sm:grid-cols-3 md:grid-cols-5">
          {FEATURES.map(([label, icon], i) => (
            <li key={label} className="flex flex-col items-center gap-4 text-center" data-reveal data-delay={String(i * 0.06)}>
              <span className="grid h-16 w-16 place-items-center rounded-full bg-maroon text-ivory">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{icon}</svg>
              </span>
              <span className="text-[13px] font-medium tracking-[0.12em] text-maroon uppercase">{t(label)}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* ── A spread for each collection ─────────────────────────
          Magazine-style: a sticky panel (number, title, colours woven, pieces / from, button) beside the pieces,
          set in a staggered rhythm. Rows alternate sides; each takes its accent from its own pieces' colours.
          On phones the pieces become a swipeable rail. */}
      {categories
        .map((c, idx) => ({ c, idx }))
        .filter(({ c }) => c.products.length > 0)
        .map(({ c, idx }, i) => {
          const flip = i % 2 === 1;
          const grounds = [...new Set(c.products.map((p) => paletteFromText(p.color ?? `${p.slug} ${p.name}`)?.[0]).filter((x): x is string => !!x))];
          const accent = grounds[0] ?? "#7a1a22";
          const num = String(i + 1).padStart(2, "0");
          return (
            <section key={c.id} className={`relative overflow-x-clip border-b border-line ${flip ? "bg-paper" : ""}`}>
              {/* Big woven numeral behind the spread, in the collection's own colour */}
              <span
                aria-hidden
                className={`pointer-events-none absolute -top-10 select-none font-display text-[clamp(12rem,26vw,24rem)] leading-none opacity-[0.07] ${flip ? "-left-6" : "-right-6"}`}
                style={{ color: accent }}
              >
                {num}
              </span>

              <div className="relative mx-auto grid max-w-[1400px] gap-10 px-5 py-20 md:px-8 md:py-28 lg:grid-cols-12 lg:gap-14">
                <header className={`lg:col-span-4 ${flip ? "lg:order-last" : ""}`}>
                  <div className="lg:sticky lg:top-32">
                    <p className="eyebrow flex items-center gap-3" data-reveal>
                      <span className="font-display text-[22px] tracking-normal text-maroon not-italic">{num}</span>
                      <span className="h-px w-10" style={{ background: accent }} aria-hidden />
                      {t("col.eyebrow")}
                    </p>
                    <h2 key={cat(c)} className="section-title mt-4" data-split>{cat(c)}</h2>
                    <p className="mt-5 max-w-sm text-muted" data-reveal>{catDesc(c, idx)}</p>

                    {grounds.length > 0 && (
                      <div className="mt-7 flex items-center gap-3" data-reveal>
                        <span className="text-[13px] tracking-[0.1em] text-muted uppercase">{t("row.wovenIn")}</span>
                        <span className="flex -space-x-1.5">
                          {grounds.map((g) => (
                            <span key={g} className="h-6 w-6 rotate-45 border-2 border-ivory shadow-sm" style={{ background: g }} aria-hidden />
                          ))}
                        </span>
                      </div>
                    )}

                    <dl className="mt-8 grid max-w-sm grid-cols-2 border-y border-line" data-reveal>
                      <div className="py-4 pr-4">
                        <dt className="text-[13px] tracking-[0.1em] text-muted uppercase">{t("row.pieces")}</dt>
                        <dd className="mt-1 font-display text-4xl text-maroon">{c._count.products}</dd>
                      </div>
                      <div className="border-l border-line py-4 pl-5">
                        <dt className="text-[13px] tracking-[0.1em] text-muted uppercase">{t("card.from")}</dt>
                        <dd className="mt-1 font-display text-4xl text-maroon"><Money inr={fromPrice.get(c.id) ?? 0} /></dd>
                      </div>
                    </dl>

                    <Link href={`/shop?category=${c.slug}`} className="btn btn-primary mt-8" data-reveal data-magnetic>
                      {t("row.viewAll", { name: cat(c) })} →
                    </Link>
                  </div>
                </header>

                <div className="lg:col-span-8">
                  <div className="-mx-5 flex snap-x snap-mandatory items-start gap-5 overflow-x-auto px-5 pb-4 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3 lg:gap-8">
                    {c.products.map((p, k) => (
                      <ProductCard key={p.id} p={p} index={k} className={`w-[72%] shrink-0 snap-start sm:w-auto ${k % 3 === 1 ? "lg:mt-20" : ""}`} />
                    ))}
                    {/* A short collection: a light "on the loom" card keeps the rhythm instead of an empty gap */}
                    {c.products.length < 3 && (
                      <Link
                        href={`/shop?category=${c.slug}`}
                        className={`group relative flex aspect-[4/5] w-[72%] shrink-0 snap-start flex-col items-center justify-center overflow-hidden border border-dashed p-8 text-center sm:w-auto lg:aspect-auto lg:min-h-[420px] lg:self-stretch ${LOOM_SPAN[c.products.length]} ${c.products.length === 1 ? "lg:mt-20" : ""}`}
                        style={{ borderColor: accent }}
                        data-reveal
                      >
                        <PatolaArt seed={`loom-${c.slug}`} colors={c.products[0].color} className="absolute inset-0 h-full w-full opacity-[0.08] transition-transform duration-[1.2s] ease-[var(--ease-out-expo)] group-hover:scale-105" />
                        {/* A shuttle crossing the warp */}
                        <svg width="64" height="40" viewBox="0 0 64 40" aria-hidden className="relative text-maroon">
                          {[8, 16, 24, 32, 40, 48, 56].map((x) => <path key={x} d={`M${x} 2v36`} stroke="currentColor" strokeOpacity="0.35" />)}
                          <g className="loom-shuttle"><path d="M2 20c6-5 14-5 20 0-6 5-14 5-20 0Z" fill="var(--color-marigold)" /><path d="M6 20h12" stroke="currentColor" /></g>
                        </svg>
                        <span className="relative mt-6 font-display text-[clamp(1.6rem,2.4vw,2.2rem)] leading-tight text-maroon">{t("row.more")}</span>
                        <span className="relative mt-3 max-w-xs text-[15px] text-muted">{t("row.moreSub")}</span>
                        <span className="link-line relative mt-6 text-[15px] font-medium text-teal">{t("row.explore")} →</span>
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            </section>
          );
        })}

      {/* ── Shop by colour: woven diamonds that open into circles ── */}
      <section className="overflow-hidden bg-maroon-dark text-ivory">
        <div className="mx-auto max-w-[1400px] px-5 py-20 md:px-8 md:py-24">
          <div className="mx-auto mb-14 max-w-2xl text-center">
            <p className="mb-3 text-[13px] tracking-[0.18em] text-marigold uppercase" data-reveal>{t("sw.eyebrow")}</p>
            <h2 className="section-title !text-ivory" data-reveal>{t("sw.title")}</h2>
            <span className="mx-auto mt-5 block h-px w-14 bg-marigold/60" data-draw aria-hidden />
            <p className="mt-5 text-ivory/70" data-reveal>{t("sw.sub")}</p>
          </div>
          <ul className="grid grid-cols-3 gap-x-6 gap-y-12 md:grid-cols-6">
            {SWATCHES.map(([label, q, palette], i) => (
              <li key={q} data-reveal data-delay={String(i * 0.07)}>
                <Link href={`/shop?q=${q}`} className="group flex flex-col items-center gap-6 text-center">
                  <span className="relative block aspect-square w-[70%]">
                    <span className="absolute inset-0 rotate-45 overflow-hidden border border-ivory/30 transition-[rotate,border-radius] duration-700 ease-[var(--ease-out-expo)] group-hover:rotate-0 group-hover:rounded-full">
                      <PatolaArt
                        seed={`swatch-${q}`}
                        palette={palette}
                        className="absolute -inset-[21%] h-[142%] w-[142%] -rotate-45 transition-[rotate,scale] duration-700 ease-[var(--ease-out-expo)] group-hover:rotate-0 group-hover:scale-110"
                      />
                    </span>
                  </span>
                  <span className="text-[13px] tracking-[0.14em] uppercase transition-colors group-hover:text-marigold">{t(label)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── How it's made ────────────────────────────────────── */}
      <section id="craft" className="mx-auto max-w-[1400px] scroll-mt-28 px-5 py-20 md:px-8 md:py-24">
        <SectionHead eyebrow={t("steps.eyebrow")} title={t("steps.title")} sub={t("steps.sub")} />
        <ol className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
          {([1, 2, 3, 4] as const).map((n, i) => (
            <li key={n} className="text-center" data-reveal data-delay={String(i * 0.08)}>
              <div className="mx-auto mb-6 aspect-square w-full max-w-[260px] overflow-hidden" data-img-reveal>
                <PatolaArt seed={`step-${n}`} palette={[0, 2, 1, 5][i]} className="h-full w-full" />
              </div>
              <p className="text-[13px] tracking-[0.16em] text-maroon uppercase">{t("steps.step")} {String(n).padStart(2, "0")}</p>
              <h3 className="mt-2 font-display text-3xl">{t(`step${n}.t`)}</h3>
              <p className="mx-auto mt-3 max-w-xs text-[15px] leading-relaxed text-muted">{t(`step${n}.b`)}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ── Customer words ───────────────────────────────────── */}
      <section className="border-t border-line bg-paper">
        <div className="mx-auto max-w-[1400px] px-5 py-20 md:px-8 md:py-24">
          <SectionHead eyebrow={t("rev.eyebrow")} title={t("rev.title")} />
          <div className="grid gap-6 md:grid-cols-3">
            {QUOTES.map(([q, name, city], i) => (
              <figure key={name} className="flex flex-col items-center gap-5 border border-line bg-ivory px-8 py-10 text-center" data-reveal data-delay={String(i * 0.08)}>
                <span className="text-sm tracking-[0.3em] text-gold-deep" aria-label="5/5">★★★★★</span>
                <blockquote className="font-display text-2xl leading-snug">“{t(q)}”</blockquote>
                <figcaption className="text-[13px] tracking-[0.12em] text-muted uppercase">{name} · {city}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
