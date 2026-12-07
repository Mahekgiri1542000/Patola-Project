import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { BlogForm } from "@/components/admin/BlogForm";

export const metadata = { title: "New blog post" };

export default async function NewBlogPost() {
  await requirePermission("blog");
  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/blog" className="text-sm text-muted hover:text-ink">← All posts</Link>
        <h1 className="mt-2 text-4xl text-maroon">New post</h1>
      </div>
      <BlogForm />
    </div>
  );
}
