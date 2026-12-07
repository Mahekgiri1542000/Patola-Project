import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getClientIp, getCurrentUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { getT } from "@/lib/prefs";
import { after } from "next/server";
import { notifyChat } from "@/lib/notify";
import { publish } from "@/lib/chat-bus";
import { agentIsActive, assistantReply, createThread, findThread, INTENTS, toWire } from "@/lib/chat";

export const dynamic = "force-dynamic";

// GET /api/chat?after=ISO → the visitor's messages (newer than `after`)
export async function GET(req: Request) {
  const thread = await findThread();
  if (!thread) return NextResponse.json({ messages: [], agent: false });
  const after = new URL(req.url).searchParams.get("after");
  const since = after && !Number.isNaN(Date.parse(after)) ? new Date(after) : undefined;
  const messages = await prisma.chatMessage.findMany({
    where: { threadId: thread.id, ...(since && { createdAt: { gt: since } }) },
    orderBy: { createdAt: "asc" },
    take: 200,
  });
  return NextResponse.json({ messages: messages.map(toWire), agent: agentIsActive(thread) }, { headers: { "Cache-Control": "no-store" } });
}

const Body = z.object({
  body: z.string().trim().min(1).max(1000),
  intent: z.enum(INTENTS).optional(),
  page: z.string().max(200).optional(),
});

// POST /api/chat { body, intent? } → stores the message, and the assistant's reply when staff aren't active
export async function POST(req: Request) {
  const ip = await getClientIp();
  // The visitor's language (from the preferences cookie): errors and assistant replies use it.
  const t = await getT();
  if (!rateLimit(`chat:${ip}`, 20, 60_000).ok) {
    return NextResponse.json({ error: t("bot.err.rate") }, { status: 429 });
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: t("bot.err.invalid") }, { status: 400 });
  const { body, intent, page } = parsed.data;

  const user = await getCurrentUser();
  let thread = await findThread();
  const isNew = !thread;
  if (!thread) thread = await createThread(user?.id ?? null, page?.startsWith("/") ? page : null);
  else if (user && !thread.userId) thread = await prisma.chatThread.update({ where: { id: thread.id }, data: { userId: user.id } });

  const created = [await prisma.chatMessage.create({ data: { threadId: thread.id, sender: "VISITOR", body } })];

  let status = thread.status === "CLOSED" ? "OPEN" : thread.status;
  if (!agentIsActive(thread)) {
    const reply = await assistantReply(body, intent ?? null, user?.id ?? null, t);
    created.push(
      await prisma.chatMessage.create({
        data: { threadId: thread.id, sender: "BOT", body: reply.body, meta: reply.meta ? JSON.stringify(reply.meta) : null },
      }),
    );
    if (reply.handoff) status = "WAITING";
  }

  await prisma.chatThread.update({
    where: { id: thread.id },
    data: { status, lastMessageAt: new Date(), unreadAdmin: { increment: 1 } },
  });

  // Live: to every open admin console, and to the visitor's other open tabs.
  const agent = agentIsActive(thread);
  publish({ type: "messages", threadId: thread.id, messages: created.map(toWire), agent });
  publish({ type: "thread", threadId: thread.id, audience: "admin" });

  // Admin bell (and email/SMS when the visitor asks for a person).
  const threadId = thread.id;
  const kind = status === "WAITING" && thread.status !== "WAITING" ? "handoff" : isNew ? "new" : "message";
  after(() => notifyChat(threadId, kind, body));

  return NextResponse.json({ messages: created.map(toWire), agent });
}
