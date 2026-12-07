import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { toWire } from "@/lib/chat";
import { publish } from "@/lib/chat-bus";

export const dynamic = "force-dynamic";

async function admin() {
  const u = await getCurrentUser();
  return u && u.role === "ADMIN" && u.mfa ? u : null;
}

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
        preview: t.messages[0] ? `${t.messages[0].sender === "AGENT" ? "You: " : ""}${t.messages[0].body}` : "",
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("reply"), threadId: z.string().min(1).max(40), body: z.string().trim().min(1).max(2000) }),
  z.object({ action: z.literal("read"), threadId: z.string().min(1).max(40) }),
  z.object({ action: z.literal("close"), threadId: z.string().min(1).max(40) }),
]);

export async function POST(req: Request) {
  if (!(await admin())) return new NextResponse("Forbidden", { status: 403 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const d = parsed.data;

  const thread = await prisma.chatThread.findUnique({ where: { id: d.threadId } });
  if (!thread) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (d.action === "reply") {
    const now = new Date();
    const msg = await prisma.chatMessage.create({ data: { threadId: thread.id, sender: "AGENT", body: d.body } });
    await prisma.chatThread.update({
      where: { id: thread.id },
      data: { agentActiveAt: now, lastMessageAt: now, status: "OPEN", unreadAdmin: 0 },
    });
    // Live: straight to the customer's chat window, and to other admins.
    publish({ type: "messages", threadId: thread.id, messages: [toWire(msg)], agent: true });
    publish({ type: "thread", threadId: thread.id, audience: "admin" });
    return NextResponse.json({ message: toWire(msg) });
  }
  await prisma.chatThread.update({
    where: { id: thread.id },
    data: d.action === "read" ? { unreadAdmin: 0 } : { status: "CLOSED", unreadAdmin: 0, agentActiveAt: null },
  });
  publish({ type: "thread", threadId: thread.id, audience: "admin" });
  return NextResponse.json({ ok: true });
}
