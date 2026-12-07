"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import type { AdminFormState } from "@/app/admin/actions";
import { deleteBlogPost, saveBlogPost } from "@/app/admin/blog/actions";
import { BlogBody } from "@/components/blog/BlogBody";

export type BlogPostData = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  coverImage: string | null;
  tags: string;
  status: string;
};

const HELP: [string, string][] = [
  ["## Heading", "section heading"],
  ["**bold**  *italic*", "emphasis"],
  ["[words](https://…)", "link (or /shop, /product/…)"],
  ["- item", "bullet list"],
  ["1. item", "numbered list"],
  ["> words", "quote"],
  ["![caption](image address)", "picture on its own line"],
];

export function BlogForm({ post, saved }: { post?: BlogPostData; saved?: string }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(saveBlogPost, undefined);
  const [title, setTitle] = useState(post?.title ?? "");
  const [body, setBody] = useState(post?.body ?? "");
  const [cover, setCover] = useState(post?.coverImage ?? "");
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const live = post?.status === "PUBLISHED";

  async function upload(file: File | undefined, into: "cover" | "body") {
    if (!file) return;
    setUploading(true);
    setUploadErr("");
    try {
      const fd = new FormData();
      fd.set("file", file);
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error || "Upload failed");
      if (into === "cover") setCover(data.url);
      else {
        const el = bodyRef.current;
        const at = el?.selectionStart ?? body.length;
        const snippet = `\n\n![${file.name.replace(/\.[^.]+$/, "")}](${data.url})\n\n`;
        setBody((b) => (b.slice(0, at) + snippet + b.slice(at)).replace(/\n{3,}/g, "\n\n"));
      }
    } catch (e) {
      setUploadErr(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  const msg = state ?? (saved ? { ok: saved === "published" ? "Published. It's live on the blog." : "Draft saved." } : undefined);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <form action={action} id="blog-form" className="card space-y-5 p-6">
        {post && <input type="hidden" name="id" value={post.id} />}
        <div>
          <label className="label" htmlFor="b-title">Title</label>
          <input id="b-title" name="title" value={title} onChange={(e) => setTitle(e.target.value)} className="input text-lg" required maxLength={140} placeholder="e.g. How a Patan double ikat saree is made" />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="label" htmlFor="b-slug">Web address</label>
            <div className="flex items-center border border-line bg-ivory">
              <span className="pl-3 text-sm text-muted">/blog/</span>
              <input id="b-slug" name="slug" defaultValue={post?.slug} className="min-w-0 flex-1 bg-transparent px-1 py-2.5 text-sm outline-none" pattern="[a-z0-9\-]*" placeholder="made from the title" />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="b-tags">Tags (comma separated)</label>
            <input id="b-tags" name="tags" defaultValue={post?.tags} className="input" placeholder="craft, care, weddings" maxLength={200} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="b-excerpt">Short summary</label>
          <textarea id="b-excerpt" name="excerpt" defaultValue={post?.excerpt} rows={2} maxLength={300} className="input resize-y" placeholder="One or two sentences for the blog list and search results." />
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="label mb-0">Post</span>
            <div className="flex overflow-hidden rounded-full border border-line text-xs">
              {(["write", "preview"] as const).map((x) => (
                <button key={x} type="button" onClick={() => setTab(x)} className={`px-3 py-1 capitalize ${tab === x ? "bg-maroon text-ivory" : "hover:bg-sand"}`}>{x}</button>
              ))}
            </div>
          </div>
          <textarea
            ref={bodyRef}
            name="body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={22}
            className={`input font-mono text-[13.5px] leading-relaxed ${tab === "write" ? "" : "hidden"}`}
            placeholder={"Start writing…\n\n## A heading\n\nA paragraph with **bold** words and a [link](/shop)."}
            required
          />
          {tab === "preview" && (
            <div className="min-h-[300px] border border-line bg-ivory p-6">
              {title && <h1 className="mb-6 font-display text-4xl leading-tight">{title}</h1>}
              {body.trim() ? <BlogBody body={body} /> : <p className="text-sm text-muted">Nothing to preview yet.</p>}
            </div>
          )}
          <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-xs text-maroon underline">
            {uploading ? "Uploading…" : "Insert a picture into the post"}
            <input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={uploading} onChange={(e) => { upload(e.target.files?.[0], "body"); e.target.value = ""; }} />
          </label>
        </div>

        {msg?.error && <p className="alert-error">{msg.error}</p>}
        {msg?.ok && <p className="alert-ok">{msg.ok}</p>}
      </form>

      <aside className="space-y-5">
        <div className="card space-y-3 p-5">
          <p className="flex items-center justify-between text-sm">
            Status
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] uppercase tracking-[0.08em] ${live ? "bg-teal text-ivory" : "bg-sand"}`}>{live ? "Published" : "Draft"}</span>
          </p>
          <button form="blog-form" name="intent" value="publish" className="btn btn-primary w-full" disabled={pending || uploading}>
            {pending ? "Saving…" : live ? "Update post" : "Publish"}
          </button>
          <button form="blog-form" name="intent" value={live ? "unpublish" : "draft"} className="btn btn-outline w-full" disabled={pending || uploading}>
            {live ? "Unpublish (back to draft)" : "Save draft"}
          </button>
          {live && post && (
            <Link href={`/blog/${post.slug}`} target="_blank" className="block text-center text-sm text-maroon underline">View on the blog ↗</Link>
          )}
        </div>

        <div className="card space-y-3 p-5">
          <p className="label mb-0">Cover image</p>
          <input type="hidden" name="coverImage" value={cover} form="blog-form" />
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" className="aspect-[16/10] w-full bg-sand object-cover" />
          ) : (
            <div className="grid aspect-[16/10] place-items-center border border-dashed border-line text-xs text-muted">No cover image</div>
          )}
          <div className="flex gap-2">
            <label className="btn btn-outline btn-sm flex-1 cursor-pointer justify-center">
              {uploading ? "Uploading…" : cover ? "Replace" : "Upload"}
              <input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={uploading} onChange={(e) => { upload(e.target.files?.[0], "cover"); e.target.value = ""; }} />
            </label>
            {cover && <button type="button" className="btn btn-outline btn-sm" onClick={() => setCover("")}>Remove</button>}
          </div>
          {uploadErr && <p className="alert-error">{uploadErr}</p>}
        </div>

        <div className="card p-5">
          <p className="label">Formatting</p>
          <dl className="space-y-1.5 text-xs">
            {HELP.map(([code, what]) => (
              <div key={code} className="flex justify-between gap-3"><dt className="font-mono text-maroon">{code}</dt><dd className="text-right text-muted">{what}</dd></div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-muted">Leave an empty line between paragraphs.</p>
        </div>

        {post && (
          <form action={deleteBlogPost} className="card p-5">
            <input type="hidden" name="id" value={post.id} />
            {confirmDelete ? (
              <div className="space-y-2">
                <p className="text-sm">Delete this post for good? It can't be undone.</p>
                <div className="flex gap-2">
                  <button className="btn btn-sm flex-1 bg-maroon text-ivory">Delete</button>
                  <button type="button" className="btn btn-outline btn-sm flex-1" onClick={() => setConfirmDelete(false)}>Keep</button>
                </div>
              </div>
            ) : (
              <button type="button" className="w-full text-sm text-maroon underline" onClick={() => setConfirmDelete(true)}>Delete post…</button>
            )}
          </form>
        )}
      </aside>
    </div>
  );
}
