import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/lib/prefs";

// Starter policy text, in lib/i18n/dict/orders.ts under "policy.{slug}.*". Review with your own
// terms (and a lawyer) before launch. Each number is how many points a section has:
// policy.{slug}.s{n}.h is the section heading and policy.{slug}.s{n}.{i} its points.
const POLICIES: Record<string, number[]> = {
  returns: [2, 4, 1, 3, 1],
  shipping: [2, 2, 2, 1, 1],
};

export function generateStaticParams() {
  return Object.keys(POLICIES).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!POLICIES[slug]) return {};
  const t = await getT();
  return { title: t(`policy.${slug}.title`) };
}

export default async function PolicyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = POLICIES[slug];
  if (!p) notFound();
  const t = await getT();
  const k = (rest: string) => t(`policy.${slug}.${rest}`);
  return (
    <div className="mx-auto max-w-3xl px-5 pb-24 pt-12 md:px-10">
      <p className="eyebrow mb-5">{t("policy.eyebrow")}</p>
      <h1 key={k("title")} className="text-[clamp(3rem,7vw,5.5rem)] leading-[0.92]" data-split="load">{k("title")}</h1>
      <p className="mt-8 text-lg leading-relaxed text-ink/80">{k("intro")}</p>
      <div className="mt-14 divide-y divide-ink/15 border-y border-ink/15">
        {p.map((count, s) => (
          <section key={s} className="grid gap-4 py-8 md:grid-cols-[200px_1fr]">
            <h2 className="font-display text-2xl">{k(`s${s + 1}.h`)}</h2>
            <ul className="space-y-3 leading-relaxed text-ink/80">
              {Array.from({ length: count }, (_, i) => <li key={i}>{k(`s${s + 1}.${i + 1}`)}</li>)}
            </ul>
          </section>
        ))}
      </div>
      <div className="mt-12 flex flex-wrap gap-3">
        <Link href="/track" className="btn btn-primary">{t("policy.trackBtn")}</Link>
        <Link href="/account" className="btn btn-outline">{t("policy.myOrders")}</Link>
      </div>
    </div>
  );
}
