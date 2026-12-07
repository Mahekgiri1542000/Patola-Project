import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Blog" };

const fmt = (d: Date) => d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

export default async function AdminBlog({ searchParams }: { searchParams: Promise<{ status?: string; deleted?: string }> }) {
  await requirePermission("blog");
  const { status, deleted } = await searchParams;
  const filter = status === "PUBLISHED" || status === "DRAFT" ? status : undefined;
  const [posts, counts] = await Promise.all([
    prisma.blogPost.findMany({
      where: filter ? { status: filter } : {},
      orderBy: { updatedAt: "desc" },
      select: { id: true, title: true, slug: true, status: true, publishedAt: true, updatedAt: true, tags: true, author: { select: { name: true } } },
    }),
    prisma.blogPost.groupBy({ by: ["status"], _count: true }),
  ]);
  const n = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  const tabs: [string, string | undefined, number][] = [["All", undefined, n("PUBLISHED") + n("DRAFT")], ["Published", "PUBLISHED", n("PUBLISHED")], ["Drafts", "DRAFT", n("DRAFT")]];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl text-maroon">Blog</h1>
          <p className="text-sm text-muted">Stories, care guides and news, shown at <Link href="/blog" className="underline" target="_blank">/blog</Link>.</p>
        </div>
        <Link href="/admin/blog/new" className="btn btn-primary">New post</Link>
      </div>
      {deleted && <p className="alert-ok">Post deleted.</p>}
      <div className="flex gap-2">
        {tabs.map(([label, s, count]) => (
          <Link key={label} href={s ? `/admin/blog?status=${s}` : "/admin/blog"} className={`rounded-full border px-3 py-1 text-sm ${filter === s ? "border-maroon bg-maroon text-ivory" : "border-line hover:border-ink/40"}`}>
            {label} <span className="opacity-70">{count}</span>
          </Link>
        ))}
      </div>
      {posts.length === 0 ? (
        <div className="card p-10 text-center text-sm text-muted">
          No posts yet. <Link href="/admin/blog/new" className="text-maroon underline">Write the first one</Link>.
        </div>
      ) : (
        <ul className="card divide-y divide-line">
          {posts.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-4 p-4">
              <div className="min-w-0 flex-1">
                <Link href={`/admin/blog/${p.id}`} className="font-medium hover:text-maroon">{p.title}</Link>
                <p className="truncate text-xs text-muted">
                  /blog/{p.slug} · {p.author?.name ?? "Former staff"} · {p.status === "PUBLISHED" && p.publishedAt ? `published ${fmt(p.publishedAt)}` : `edited ${fmt(p.updatedAt)}`}
                  {p.tags && <> · {p.tags}</>}
                </p>
              </div>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] uppercase tracking-[0.08em] ${p.status === "PUBLISHED" ? "bg-teal text-ivory" : "bg-sand"}`}>
                {p.status === "PUBLISHED" ? "Published" : "Draft"}
              </span>
              <Link href={`/admin/blog/${p.id}`} className="btn btn-outline btn-sm">Edit</Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
