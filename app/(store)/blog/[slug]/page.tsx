import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getPrefs, getT } from "@/lib/prefs";
import { BlogBody, readMinutes } from "@/components/blog/BlogBody";
import { Cover, dateIn } from "@/components/blog/BlogCover";

// Only published posts are public; drafts are visible in the admin editor's preview.
const getPost = (slug: string) =>
  prisma.blogPost.findFirst({ where: { slug, status: "PUBLISHED" }, include: { author: { select: { name: true } } } });

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getPost((await params).slug);
  if (!p) return {};
  return {
    title: p.title,
    description: p.excerpt || p.body.slice(0, 160),
    openGraph: { title: p.title, description: p.excerpt || undefined, type: "article", images: p.coverImage ? [p.coverImage] : undefined },
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await getPost(slug);
  if (!p) notFound();
  const [t, { lang }] = await Promise.all([getT(), getPrefs()]);
  const more = await prisma.blogPost.findMany({
    where: { status: "PUBLISHED", NOT: { id: p.id } },
    orderBy: { publishedAt: "desc" },
    take: 3,
    select: { title: true, slug: true, coverImage: true, publishedAt: true },
  });
  const tags = p.tags.split(",").map((x) => x.trim()).filter(Boolean);

  return (
    <article className="pb-24 pt-10" key={p.id}>
      <div className="mx-auto max-w-3xl px-5 md:px-10">
        <Link href="/blog" className="font-mono text-[11px] tracking-[0.14em] text-muted uppercase link-line hover:text-ink">← {t("blog.back")}</Link>
        <p className="mt-10 font-mono text-[11px] tracking-[0.14em] text-muted uppercase">
          {p.publishedAt && dateIn(lang, p.publishedAt)} · {t("blog.minRead", { n: readMinutes(p.body) })}
        </p>
        <h1 key={p.title} className="mt-4 text-[clamp(2.6rem,6vw,5rem)] leading-[0.95] tracking-[-0.02em]" data-split="load">{p.title}</h1>
        {p.excerpt && <p className="mt-6 text-xl leading-relaxed text-ink/75">{p.excerpt}</p>}
        {p.author && <p className="mt-6 text-sm text-muted">{t("blog.by", { name: p.author.name })}</p>}
      </div>

      {p.coverImage && (
        <div className="mx-auto mt-12 max-w-[1200px] px-5 md:px-10" data-img-reveal>
          <div className="aspect-[16/9] overflow-hidden bg-sand"><Cover src={p.coverImage} alt={p.title} /></div>
        </div>
      )}

      <div className="mx-auto mt-12 max-w-3xl px-5 md:px-10">
        <BlogBody body={p.body} />
        {tags.length > 0 && (
          <ul className="mt-12 flex flex-wrap gap-2 border-t border-ink/15 pt-6">
            {tags.map((tag) => <li key={tag} className="rounded-full border border-ink/20 px-3 py-1 text-xs">{tag}</li>)}
          </ul>
        )}
        <Link href="/shop" className="btn btn-primary mt-10">{t("blog.shopCta")}</Link>
      </div>

      {more.length > 0 && (
        <section className="mx-auto mt-28 max-w-[1600px] px-5 md:px-10">
          <h2 className="mb-10 border-b border-ink/15 pb-6 text-[clamp(2rem,4vw,3.5rem)]">{t("blog.more")}</h2>
          <div className="grid gap-x-8 gap-y-12 sm:grid-cols-3">
            {more.map((m) => (
              <Link key={m.slug} href={`/blog/${m.slug}`} className="group block">
                <div className="aspect-[4/3] overflow-hidden bg-sand"><Cover src={m.coverImage} alt={m.title} className="transition-transform duration-700 group-hover:scale-[1.04]" /></div>
                <p className="mt-4 font-mono text-[11px] tracking-[0.14em] text-muted uppercase">{m.publishedAt && dateIn(lang, m.publishedAt)}</p>
                <h3 className="mt-2 font-display text-2xl leading-tight group-hover:text-maroon">{m.title}</h3>
              </Link>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
