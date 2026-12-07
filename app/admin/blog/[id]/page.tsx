import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { BlogForm } from "@/components/admin/BlogForm";

export const metadata = { title: "Edit blog post" };

export default async function EditBlogPost({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  await requirePermission("blog");
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const p = await prisma.blogPost.findUnique({ where: { id } });
  if (!p) notFound();
  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/blog" className="text-sm text-muted hover:text-ink">← All posts</Link>
        <h1 className="mt-2 text-4xl text-maroon">Edit post</h1>
      </div>
      <BlogForm
        saved={saved}
        post={{ id: p.id, title: p.title, slug: p.slug, excerpt: p.excerpt, body: p.body, coverImage: p.coverImage, tags: p.tags, status: p.status }}
      />
    </div>
  );
}
