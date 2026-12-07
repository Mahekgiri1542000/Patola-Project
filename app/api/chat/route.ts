import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getClientIp, getCurrentUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { getT } from "@/lib/prefs";
import { after } from "next/server";
import { notifyChat } from "@/lib/notify";
import { publish } from "@/lib/chat-bus";
import { agentIsActive, assistantReply, createThread, findUserThread, INTENTS, toWire, type ChatFile, type ChatMeta } from "@/lib/chat";
import { checkFiles, filesSummary, saveChatFiles } from "@/lib/chat-files";

export const dynamic = "force-dynamic";

// Chat needs an account: visitors who aren't signed in are asked to sign in or create one.

// GET /api/chat?after=ISO → the signed-in customer's messages (newer than `after`)
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ messages: [], agent: false, signedIn: false }, { headers: { "Cache-Control": "no-store" } });
  const thread = await findUserThread(user.id);
  if (!thread) return NextResponse.json({ messages: [], agent: false, signedIn: true }, { headers: { "Cache-Control": "no-store" } });
  const after = new URL(req.url).searchParams.get("after");
  const since = after && !Number.isNaN(Date.parse(after)) ? new Date(after) : undefined;
  const messages = await prisma.chatMessage.findMany({
    where: { threadId: thread.id, ...(since && { createdAt: { gt: since } }) },
    orderBy: { createdAt: "asc" },
    take: 200,
  });
  return NextResponse.json({ messages: messages.map(toWire), agent: agentIsActive(thread), signedIn: true }, { headers: { "Cache-Control": "no-store" } });
}

const Body = z.object({
  body: z.string().trim().max(1000).default(""),
  intent: z.enum(INTENTS).optional(),
  page: z.string().max(200).optional(),
});

// POST /api/chat { body, intent? } → stores the message, and the assistant's reply when staff aren't active.
// With photos or PDFs it's multipart form data instead: body, page and up to 3 "file" fields.
export async function POST(req: Request) {
  const ip = await getClientIp();
  // The visitor's language (from the preferences cookie): errors and assistant replies use it.
  const t = await getT();
  if (!rateLimit(`chat:${ip}`, 20, 60_000).ok) {
    return NextResponse.json({ error: t("bot.err.rate") }, { status: 429 });
  }
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: t("chat.loginRequired"), signedIn: false }, { status: 401 });

  let input: unknown = null;
  let uploads: File[] = [];
  if (req.headers.get("content-type")?.startsWith("multipart/form-data")) {
    const form = await req.formData().catch(() => null);
    if (form) {
      uploads = form.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
      input = { body: form.get("body") ?? undefined, page: form.get("page") ?? undefined };
    }
  } else {
    input = await req.json().catch(() => null);
  }
  const parsed = Body.safeParse(input);
  if (!parsed.success || (!parsed.data.body && !uploads.length)) return NextResponse.json({ error: t("bot.err.invalid") }, { status: 400 });
  const { body, intent, page } = parsed.data;

  let files: ChatFile[] = [];
  if (uploads.length) {
    if (!rateLimit(`chatfile:${ip}`, 15, 10 * 60_000).ok) return NextResponse.json({ error: t("bot.err.rate") }, { status: 429 });
    const check = checkFiles(uploads);
    if (!check.ok) return NextResponse.json({ error: t(check.reason === "count" ? "chat.fileMax" : "chat.fileSize") }, { status: 413 });
    const saved = await saveChatFiles(uploads);
    if (!saved) return NextResponse.json({ error: t("chat.fileType") }, { status: 415 });
    files = saved;
  }

  let thread = await findUserThread(user.id);
  const isNew = !thread;
  if (!thread) thread = await createThread(user.id, page?.startsWith("/") ? page : null);

  const created = [
    await prisma.chatMessage.create({
      data: { threadId: thread.id, sender: "VISITOR", body, meta: files.length ? JSON.stringify({ files } satisfies ChatMeta) : null },
    }),
  ];

  let status = thread.status === "CLOSED" ? "OPEN" : thread.status;
  if (!agentIsActive(thread)) {
    // A photo or document needs a person to look at it.
    const reply = files.length ? { body: t("bot.gotFile"), handoff: true, meta: undefined } : await assistantReply(body, intent ?? null, user.id, t);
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
  const preview = [body, files.length ? filesSummary(files) : ""].filter(Boolean).join(" ");
  after(() => notifyChat(threadId, kind, preview));

  return NextResponse.json({ messages: created.map(toWire), agent });
}
