import { prisma } from "@/lib/db";
import { getCurrentUser, staffWith } from "@/lib/auth";
import { findUserThread, type ChatMeta } from "@/lib/chat";
import { readChatFile } from "@/lib/chat-files";
import { getT } from "@/lib/prefs";
import { storeName } from "@/lib/messaging";
import { makeZip } from "@/lib/zip";

export const dynamic = "force-dynamic";

/*
  GET /api/chat/export?format=txt|zip[&thread=id]
    txt: the conversation as a plain-text transcript.
    zip: the transcript plus every photo and PDF sent in it.
  A signed-in customer gets their own conversation (thread is ignored). Staff with the chat permission
  pass ?thread= to export any conversation (from Admin → Chat).
*/

const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

const stamp = (d: Date) =>
  d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
const kb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
/** Safe file name inside the zip: no path or control characters. */
const safe = (s: string) => s.replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, "_").slice(0, 80);

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const format = sp.get("format") === "zip" ? "zip" : "txt";

  const user = await getCurrentUser();
  if (!user) return notFound();
  const staff = await staffWith("chat");
  const asStaff = !!staff && !!sp.get("thread");

  const thread = asStaff
    ? await prisma.chatThread.findUnique({ where: { id: String(sp.get("thread")).slice(0, 40) }, include: { user: { select: { name: true, email: true } } } })
    : await findUserThread(user.id).then((t) => (t ? { ...t, user: { name: user.name ?? null, email: user.email } } : null));
  if (!thread) return notFound();

  const messages = await prisma.chatMessage.findMany({ where: { threadId: thread.id }, orderBy: { createdAt: "asc" } });

  // Who said what: staff exports in English from the shop's side; customers get their own language.
  const t = await getT();
  const customer = thread.user?.name || thread.user?.email || `Visitor ${thread.id.slice(-5).toUpperCase()}`;
  const label = (s: string) =>
    asStaff ? (s === "AGENT" ? "Staff" : s === "BOT" ? "Assistant" : customer) : s === "AGENT" ? t("chat.team") : s === "BOT" ? t("chat.bot") : t("chat.you");

  const files: { name: string; data: Uint8Array; date: Date }[] = [];
  const lines: string[] = [];
  for (const m of messages) {
    let meta: ChatMeta | null = null;
    try {
      meta = m.meta ? JSON.parse(m.meta) : null;
    } catch {}
    lines.push(`[${stamp(m.createdAt)}] ${label(m.sender)}${meta?.edited ? (asStaff ? " (edited)" : ` (${t("chat.edited")})`) : ""}:`);
    if (m.body) lines.push(...m.body.split("\n").map((l) => `    ${l}`));
    for (const p of meta?.products ?? []) lines.push(`    ↳ ${p.name}: /product/${p.slug}`);
    for (const f of meta?.files ?? []) {
      const inZip = `files/${String(files.length + 1).padStart(2, "0")}-${safe(f.name.replace(/\.[a-z0-9]+$/i, ""))}.${f.ext}`;
      if (format === "zip") {
        const data = await readChatFile(`${f.id}.${f.ext}`);
        if (data) files.push({ name: inZip, data: new Uint8Array(data), date: m.createdAt });
      }
      lines.push(`    📎 ${f.name} (${kb(f.size)})${format === "zip" ? ` → ${inZip}` : ""}`);
    }
    lines.push("");
  }

  const heading = asStaff ? "Chat transcript" : t("chat.transcript");
  const text = [
    `${storeName()} · ${heading}`,
    `${asStaff ? `Customer: ${customer}${thread.user?.email ? ` <${thread.user.email}>` : ""}` : customer}`,
    `${stamp(thread.createdAt)} → ${stamp(messages.at(-1)?.createdAt ?? thread.createdAt)} (IST) · ${messages.length} messages`,
    "".padEnd(60, "─"),
    "",
    ...lines,
  ].join("\r\n");

  const day = new Date().toISOString().slice(0, 10);
  const base = `guj-patolas-chat-${asStaff ? `${safe(customer).replace(/\s+/g, "-").toLowerCase()}-` : ""}${day}`;
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

  if (format === "txt") {
    // BOM so Windows Notepad shows Hindi/Gujarati and ₹ correctly.
    return new Response("﻿" + text, {
      headers: { ...headers, "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": `attachment; filename="${base}.txt"` },
    });
  }
  const zip = makeZip([{ name: "chat.txt", data: new TextEncoder().encode("﻿" + text) }, ...files]);
  return new Response(new Uint8Array(zip), {
    headers: { ...headers, "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${base}.zip"` },
  });
}
