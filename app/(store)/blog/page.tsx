import Link from "next/link";
import { prisma } from "@/lib/db";
import { getPrefs, getT } from "@/lib/prefs";
import { readMinutes } from "@/components/blog/BlogBody";
import { Cover, dateIn } from "@/components/blog/BlogCover";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("blog.metaTitle"), description: t("blog.metaDesc") };
}

export default async function BlogIndex() {
  const [t, { lang }] = await Promise.all([getT(), getPrefs()]);
  const posts = await prisma.blogPost.findMany({
    where: { status: "PUBLISHED" },
    orderBy: { publishedAt: "desc" },
    take: 60,
    select: { title: true, slug: true, excerpt: true, coverImage: true, tags: true, publishedAt: true, body: true },
  });
  const [lead, ...rest] = posts;

  return (
    <div className="mx-auto max-w-[1600px] px-5 pb-24 pt-12 md:px-10">
      <p className="eyebrow mb-5" data-reveal>{t("blog.eyebrow")}</p>
      <h1 key={t("blog.h1a")} className="text-[clamp(3rem,7vw,6rem)] leading-[0.9]" data-split="load">
        {t("blog.h1a")} <span className="italic text-maroon">{t("blog.h1b")}</span>
      </h1>
      <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink/75" data-reveal>{t("blog.intro")}</p>

      {!lead ? (
        <p className="mt-16 border-y border-ink/15 py-16 text-center text-muted">{t("blog.empty")}</p>
      ) : (
        <>
          <Link href={`/blog/${lead.slug}`} className="group mt-14 grid gap-8 border-t border-ink/15 pt-10 lg:grid-cols-12" data-reveal>
            <div className="aspect-[16/10] overflow-hidden bg-sand lg:col-span-7">
              <Cover src={lead.coverImage} alt={lead.title} className="transition-transform duration-[1.2s] ease-[var(--ease-out-expo)] group-hover:scale-[1.03]" />
            </div>
            <div className="flex flex-col justify-center lg:col-span-5">
              <p className="font-mono text-[11px] tracking-[0.14em] text-muted uppercase">
                {lead.publishedAt && dateIn(lang, lead.publishedAt)} · {t("blog.minRead", { n: readMinutes(lead.body) })}
              </p>
              <h2 className="mt-4 text-[clamp(2.2rem,3.6vw,3.6rem)] leading-[1] transition-colors group-hover:text-maroon">{lead.title}</h2>
              {lead.excerpt && <p className="mt-5 text-lg leading-relaxed text-ink/75">{lead.excerpt}</p>}
              <span className="link-line mt-8 self-start font-mono text-[11px] tracking-[0.14em] uppercase">{t("blog.read")} →</span>
            </div>
          </Link>

          {rest.length > 0 && (
            <div className="mt-20 grid gap-x-8 gap-y-16 sm:grid-cols-2 lg:grid-cols-3">
              {rest.map((p) => (
                <Link key={p.slug} href={`/blog/${p.slug}`} className="group block" data-reveal>
                  <div className="aspect-[4/3] overflow-hidden bg-sand">
                    <Cover src={p.coverImage} alt={p.title} className="transition-transform duration-[1.2s] ease-[var(--ease-out-expo)] group-hover:scale-[1.04]" />
                  </div>
                  <p className="mt-5 font-mono text-[11px] tracking-[0.14em] text-muted uppercase">
                    {p.publishedAt && dateIn(lang, p.publishedAt)} · {t("blog.minRead", { n: readMinutes(p.body) })}
                  </p>
                  <h3 className="mt-2 font-display text-[1.9rem] leading-tight transition-colors group-hover:text-maroon">{p.title}</h3>
                  {p.excerpt && <p className="mt-3 line-clamp-3 leading-relaxed text-ink/70">{p.excerpt}</p>}
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
