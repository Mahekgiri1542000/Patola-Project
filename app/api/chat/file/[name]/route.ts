import { prisma } from "@/lib/db";
import { getCurrentUser, staffWith } from "@/lib/auth";
import type { ChatMeta } from "@/lib/chat";
import { CHAT_FILE_TYPES, FILE_NAME_RE, readChatFile, type ChatFileExt } from "@/lib/chat-files";

export const dynamic = "force-dynamic";

const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

// GET /api/chat/file/{id}.{ext}: a chat attachment, only for the signed-in customer whose conversation it's in, or staff with the chat permission.
export async function GET(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const m = FILE_NAME_RE.exec(name);
  if (!m) return notFound();
  const [, id, ext] = m as unknown as [string, string, ChatFileExt];

  const user = await getCurrentUser();
  const isAdmin = !!(await staffWith("chat"));
  if (!user) return notFound();

  // The message that carries the file: in one of the customer's own conversations (any conversation for admins).
  const msg = await prisma.chatMessage.findFirst({
    where: { meta: { contains: id }, ...(!isAdmin && { thread: { userId: user.id } }) },
    select: { meta: true },
  });
  let file: NonNullable<ChatMeta["files"]>[number] | undefined;
  try {
    file = (JSON.parse(msg?.meta ?? "null") as ChatMeta | null)?.files?.find((f) => f.id === id && f.ext === ext);
  } catch {}
  if (!file) return notFound();

  const data = await readChatFile(name);
  if (!data) return notFound();

  // Photos open in the browser (or save, with ?download=1); PDFs always download, so nothing from a sent document ever runs on our origin.
  const save = ext === "pdf" || new URL(req.url).searchParams.get("download") === "1";
  const disposition = save ? "attachment" : "inline";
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
