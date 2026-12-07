"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { slugify } from "@/lib/format";
import type { AdminFormState } from "../actions";

const blogSchema = z.object({
  id: z.string().cuid().optional(),
  title: z.string().trim().min(3, "Add a title").max(140, "Keep the title under 140 characters"),
  slug: z.string().trim().max(80).regex(/^[a-z0-9-]*$/, "The web address can only use a–z, 0–9 and hyphens").optional(),
  excerpt: z.string().trim().max(300, "Keep the summary under 300 characters").default(""),
  body: z.string().trim().min(20, "Write the post (at least a sentence or two)").max(60_000, "That post is too long"),
  coverImage: z
    .string()
    .trim()
    .regex(/^(\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)|https:\/\/[^\s"'<>]+)$/, "Use an uploaded image or an https:// image address")
    .optional(),
  tags: z.string().trim().max(200).default(""),
  intent: z.enum(["draft", "publish", "unpublish"]),
});

const clean = (v: FormDataEntryValue | null) => (typeof v === "string" && v.trim() !== "" ? v : undefined);

export async function saveBlogPost(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const me = await requirePermission("blog");
  const parsed = blogSchema.safeParse({
    id: clean(fd.get("id")),
    title: fd.get("title"),
    slug: clean(fd.get("slug")),
    excerpt: fd.get("excerpt") ?? "",
    body: fd.get("body"),
    coverImage: clean(fd.get("coverImage")),
    tags: fd.get("tags") ?? "",
    intent: fd.get("intent"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, title, excerpt, body, coverImage, intent } = parsed.data;
  const slug = slugify(parsed.data.slug || title).slice(0, 80) || `post-${Date.now()}`;
  const tags = [...new Set(parsed.data.tags.split(",").map((t) => t.trim()).filter(Boolean))].slice(0, 8).join(", ");

  const clash = await prisma.blogPost.findFirst({ where: { slug, ...(id && { NOT: { id } }) }, select: { id: true } });
  if (clash) return { error: `Another post already uses the web address /blog/${slug}. Change the title or the address.` };

  const existing = id ? await prisma.blogPost.findUnique({ where: { id } }) : null;
  if (id && !existing) return { error: "That post no longer exists." };

  const status = intent === "publish" ? "PUBLISHED" : intent === "unpublish" ? "DRAFT" : (existing?.status ?? "DRAFT");
  // The first time it goes live sets its date; editing a live post later keeps it.
  const publishedAt = status === "PUBLISHED" ? (existing?.publishedAt ?? new Date()) : existing?.publishedAt ?? null;
  const data = { title, slug, excerpt, body, coverImage: coverImage ?? null, tags, status, publishedAt };

  const post = existing
    ? await prisma.blogPost.update({ where: { id: existing.id }, data })
    : await prisma.blogPost.create({ data: { ...data, authorId: me.id } });
  await audit(existing ? "blog.updated" : "blog.created", { userId: me.id, detail: `${status} /blog/${post.slug}` });

  revalidatePath("/blog");
  revalidatePath(`/blog/${post.slug}`);
  if (existing && existing.slug !== post.slug) revalidatePath(`/blog/${existing.slug}`);
  revalidatePath("/admin/blog");
  if (!existing) redirect(`/admin/blog/${post.id}?saved=${status === "PUBLISHED" ? "published" : "draft"}`);
  return { ok: intent === "publish" ? "Published. It's live on the blog." : intent === "unpublish" ? "Moved back to drafts: it's no longer on the blog." : "Saved." };
}

export async function deleteBlogPost(fd: FormData) {
  const me = await requirePermission("blog");
  const id = String(fd.get("id") ?? "");
  const post = await prisma.blogPost.findUnique({ where: { id } });
  if (post) {
    await prisma.blogPost.delete({ where: { id } });
    await audit("blog.deleted", { userId: me.id, detail: `/blog/${post.slug} ${post.title}` });
    revalidatePath("/blog");
    revalidatePath(`/blog/${post.slug}`);
  }
  revalidatePath("/admin/blog");
  redirect("/admin/blog?deleted=1");
}
