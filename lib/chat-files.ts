import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/*
  Chat attachments: photos and PDFs that customers and staff send in live chat.
  Stored outside the public folder (uploads/chat) and served only through
  /api/chat/file/[name], which checks the reader is in that conversation or is an admin.
*/

export const CHAT_FILE_MAX = 5 * 1024 * 1024; // per file
export const CHAT_FILES_TOTAL = 9 * 1024 * 1024; // per message (requests pass through middleware, which caps bodies at 10 MB)
export const CHAT_FILES_PER_MESSAGE = 3;

export type ChatFileExt = "jpg" | "png" | "webp" | "pdf";
export type ChatAttachment = { id: string; ext: ChatFileExt; name: string; size: number };

export const CHAT_FILE_TYPES: Record<ChatFileExt, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
};

export const FILE_NAME_RE = /^([a-f0-9]{32})\.(jpg|png|webp|pdf)$/;
const DIR = path.join(process.cwd(), "uploads", "chat");

/** Identify by the file's first bytes, never by its name or the browser-sent type. */
function sniff(buf: Buffer): ChatFileExt | null {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return "webp";
  if (buf.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  return null;
}

/** Display name only (never used as a path): no control or path characters, at most 80 characters. */
function cleanName(name: string, ext: ChatFileExt) {
  const base = name.replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return base || `attachment.${ext}`;
}

export type FileCheck = { ok: true } | { ok: false; reason: "count" | "size" | "type" };

/** Count and size limits, before reading anything. */
export function checkFiles(files: File[]): FileCheck {
  if (files.length > CHAT_FILES_PER_MESSAGE) return { ok: false, reason: "count" };
  if (files.some((f) => f.size > CHAT_FILE_MAX) || files.reduce((n, f) => n + f.size, 0) > CHAT_FILES_TOTAL) return { ok: false, reason: "size" };
  return { ok: true };
}

/** Reads, checks and stores the files. Returns null (and stores nothing) if any of them isn't an allowed type. */
export async function saveChatFiles(files: File[]): Promise<ChatAttachment[] | null> {
  const read = await Promise.all(files.map(async (f) => ({ f, buf: Buffer.from(await f.arrayBuffer()) })));
  const typed = read.map(({ f, buf }) => ({ f, buf, ext: sniff(buf) }));
  if (typed.some((x) => !x.ext || x.buf.length === 0)) return null;

  await mkdir(DIR, { recursive: true });
  const out: ChatAttachment[] = [];
  for (const { f, buf, ext } of typed) {
    const id = randomBytes(16).toString("hex");
    await writeFile(path.join(DIR, `${id}.${ext}`), buf, { flag: "wx" });
    out.push({ id, ext: ext!, name: cleanName(f.name, ext!), size: buf.length });
  }
  return out;
}

/** Removes stored attachments (when staff delete a message or a conversation). Missing files are ignored. */
export async function deleteChatFiles(files: { id: string; ext: string }[]) {
  await Promise.all(
    files
      .map((f) => `${f.id}.${f.ext}`)
      .filter((n) => FILE_NAME_RE.test(n))
      .map((n) => unlink(path.join(DIR, n)).catch(() => {})),
  );
}

export async function readChatFile(name: string) {
  if (!FILE_NAME_RE.test(name)) return null;
  return readFile(path.join(DIR, name)).catch(() => null);
}

/** One line for previews and notifications: "📎 photo.jpg" or "📎 2 files". */
export const filesSummary = (files: ChatAttachment[]) => (files.length === 1 ? `📎 ${files[0].name}` : `📎 ${files.length} files`);
