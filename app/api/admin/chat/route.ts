import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { staffWith } from "@/lib/auth";
import { toWire, type ChatFile, type ChatMeta } from "@/lib/chat";
import { checkFiles, deleteChatFiles, saveChatFiles } from "@/lib/chat-files";
import { publish } from "@/lib/chat-bus";

export const dynamic = "force-dynamic";

const admin = () => staffWith("chat");

// GET                     → thread list
// GET ?thread=id&after=   → messages in a thread
export async function GET(req: Request) {
  if (!(await admin())) return new NextResponse("Forbidden", { status: 403 });
  const sp = new URL(req.url).searchParams;
  const threadId = sp.get("thread");

  if (threadId) {
    const after = sp.get("after");
    const since = after && !Number.isNaN(Date.parse(after)) ? new Date(after) : undefined;
    const messages = await prisma.chatMessage.findMany({
      where: { threadId, ...(since && { createdAt: { gt: since } }) },
      orderBy: { createdAt: "asc" },
      take: 500,
    });
    return NextResponse.json({ messages: messages.map(toWire) }, { headers: { "Cache-Control": "no-store" } });
  }

  const threads = await prisma.chatThread.findMany({
    orderBy: { lastMessageAt: "desc" },
    take: 100,
    include: {
      user: { select: { name: true, email: true } },
      messages: { orderBy: { createdAt: "desc" }, take: 1, select: { body: true, sender: true } },
    },
  });
  return NextResponse.json(
    {
      threads: threads.map((t) => ({
        id: t.id,
        name: t.user?.name ?? `Visitor ${t.id.slice(-5).toUpperCase()}`,
        email: t.user?.email ?? null,
        status: t.status,
        unread: t.unreadAdmin,
        page: t.page,
        lastMessageAt: t.lastMessageAt.toISOString(),
        preview: t.messages[0] ? `${t.messages[0].sender === "AGENT" ? "You: " : ""}${t.messages[0].body || "📎 Attachment"}` : "",
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("reply"), threadId: z.string().min(1).max(40), body: z.string().trim().max(2000).default("") }),
  z.object({ action: z.literal("read"), threadId: z.string().min(1).max(40) }),
  z.object({ action: z.literal("close"), threadId: z.string().min(1).max(40) }),
  z.object({ action: z.literal("edit"), threadId: z.string().min(1).max(40), messageId: z.string().min(1).max(40), body: z.string().trim().max(2000) }),
  z.object({ action: z.literal("delete"), threadId: z.string().min(1).max(40), messageId: z.string().min(1).max(40) }),
  z.object({ action: z.literal("deleteThread"), threadId: z.string().min(1).max(40) }),
]);

const metaOf = (m: { meta: string | null }): ChatMeta => {
  try {
    return (m.meta ? JSON.parse(m.meta) : null) ?? {};
  } catch {
    return {};
  }
};

// JSON, or multipart form data for a reply with photos/PDFs (action, threadId, body, up to 3 "file" fields).
export async function POST(req: Request) {
  if (!(await admin())) return new NextResponse("Forbidden", { status: 403 });
  let input: unknown = null;
  let uploads: File[] = [];
  if (req.headers.get("content-type")?.startsWith("multipart/form-data")) {
    const form = await req.formData().catch(() => null);
    if (form) {
      uploads = form.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
      input = { action: form.get("action"), threadId: form.get("threadId"), body: form.get("body") ?? undefined };
    }
  } else {
    input = await req.json().catch(() => null);
  }
  const parsed = Body.safeParse(input);
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const d = parsed.data;

  const thread = await prisma.chatThread.findUnique({ where: { id: d.threadId } });
  if (!thread) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (d.action === "reply") {
    if (!d.body && !uploads.length) return NextResponse.json({ error: "Write a message or attach a file" }, { status: 400 });
    let files: ChatFile[] = [];
    if (uploads.length) {
      const check = checkFiles(uploads);
      if (!check.ok) {
        const error = check.reason === "count" ? "Up to 3 files per message" : "Files must be under 5 MB each (9 MB in total)";
        return NextResponse.json({ error }, { status: 413 });
      }
      const saved = await saveChatFiles(uploads);
      if (!saved) return NextResponse.json({ error: "Only JPG, PNG, WebP or PDF files can be sent" }, { status: 415 });
      files = saved;
    }
    const now = new Date();
    const msg = await prisma.chatMessage.create({
      data: { threadId: thread.id, sender: "AGENT", body: d.body, meta: files.length ? JSON.stringify({ files } satisfies ChatMeta) : null },
    });
    await prisma.chatThread.update({
      where: { id: thread.id },
      data: { agentActiveAt: now, lastMessageAt: now, status: "OPEN", unreadAdmin: 0 },
    });
    // Live: straight to the customer's chat window, and to other admins.
    publish({ type: "messages", threadId: thread.id, messages: [toWire(msg)], agent: true });
    publish({ type: "thread", threadId: thread.id, audience: "admin" });
    return NextResponse.json({ message: toWire(msg) });
  }
  // Edit a staff reply (customers' and the assistant's words are never rewritten).
  if (d.action === "edit") {
    const msg = await prisma.chatMessage.findFirst({ where: { id: d.messageId, threadId: thread.id } });
    if (!msg) return NextResponse.json({ error: "Message not found" }, { status: 404 });
    if (msg.sender !== "AGENT") return NextResponse.json({ error: "Only your team's replies can be edited" }, { status: 403 });
    const meta = metaOf(msg);
    if (!d.body && !meta.files?.length) return NextResponse.json({ error: "The message can't be empty. Delete it instead." }, { status: 400 });
    const updated = await prisma.chatMessage.update({
      where: { id: msg.id },
      data: { body: d.body, meta: JSON.stringify({ ...meta, edited: new Date().toISOString() } satisfies ChatMeta) },
    });
    publish({ type: "edited", threadId: thread.id, message: toWire(updated) });
    return NextResponse.json({ message: toWire(updated) });
  }

  // Delete one message (any sender), with its attachments.
  if (d.action === "delete") {
    const msg = await prisma.chatMessage.findFirst({ where: { id: d.messageId, threadId: thread.id } });
    if (!msg) return NextResponse.json({ error: "Message not found" }, { status: 404 });
    await prisma.chatMessage.delete({ where: { id: msg.id } });
    await deleteChatFiles(metaOf(msg).files ?? []);
    publish({ type: "deleted", threadId: thread.id, ids: [msg.id] });
    publish({ type: "thread", threadId: thread.id, audience: "admin" });
    return NextResponse.json({ ok: true });
  }

  // Delete the whole conversation, its messages and every attachment in it.
  if (d.action === "deleteThread") {
    const msgs = await prisma.chatMessage.findMany({ where: { threadId: thread.id }, select: { meta: true } });
    await prisma.chatThread.delete({ where: { id: thread.id } }); // messages go with it (cascade)
    await deleteChatFiles(msgs.flatMap((m) => metaOf(m).files ?? []));
    publish({ type: "threadDeleted", threadId: thread.id });
    return NextResponse.json({ ok: true });
  }

  await prisma.chatThread.update({
    where: { id: thread.id },
    data: d.action === "read" ? { unreadAdmin: 0 } : { status: "CLOSED", unreadAdmin: 0, agentActiveAt: null },
  });
  publish({ type: "thread", threadId: thread.id, audience: "admin" });
  return NextResponse.json({ ok: true });
}
