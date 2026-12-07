import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { findThread, type ChatMeta } from "@/lib/chat";
import { CHAT_FILE_TYPES, FILE_NAME_RE, readChatFile, type ChatFileExt } from "@/lib/chat-files";

export const dynamic = "force-dynamic";

const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

// GET /api/chat/file/{id}.{ext}: a chat attachment, only for the visitor whose conversation it's in, or an admin.
export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const m = FILE_NAME_RE.exec(name);
  if (!m) return notFound();
  const [, id, ext] = m as unknown as [string, string, ChatFileExt];

  const user = await getCurrentUser();
  const isAdmin = !!user && user.role === "ADMIN" && user.mfa;
  const thread = isAdmin ? null : await findThread();
  if (!isAdmin && !thread) return notFound();

  // The message that carries the file: in the visitor's own conversation (any conversation for admins).
  const msg = await prisma.chatMessage.findFirst({
    where: { meta: { contains: id }, ...(thread && { threadId: thread.id }) },
    select: { meta: true },
  });
  let file: NonNullable<ChatMeta["files"]>[number] | undefined;
  try {
    file = (JSON.parse(msg?.meta ?? "null") as ChatMeta | null)?.files?.find((f) => f.id === id && f.ext === ext);
  } catch {}
  if (!file) return notFound();

  const data = await readChatFile(name);
  if (!data) return notFound();

  // Photos open in the browser; PDFs download, so nothing from a sent document ever runs on our origin.
  const disposition = ext === "pdf" ? "attachment" : "inline";
  const ascii = file.name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": CHAT_FILE_TYPES[ext],
      "Content-Disposition": `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
