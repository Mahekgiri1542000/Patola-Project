"use client";

import { useEffect, useRef, useState, type ClipboardEvent, type RefObject } from "react";

/* Shared by the shop's chat window (ChatWidget) and the admin chat console. */

export type ChatFile = { id: string; ext: "jpg" | "png" | "webp" | "pdf"; name: string; size: number };

export const fileUrl = (f: Pick<ChatFile, "id" | "ext">) => `/api/chat/file/${f.id}.${f.ext}`;
const isImage = (ext: string) => ext !== "pdf";

export const FILE_ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";
const MAX_FILE = 5 * 1024 * 1024;
const MAX_TOTAL = 9 * 1024 * 1024;
export const MAX_FILES = 3;

export function fileSize(n: number) {
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/* ───────────────────────── Emoji ───────────────────────── */

const EMOJI = [
  "🙏", "😊", "🙂", "😀", "😍", "🥰", "😂", "😅", "😉", "🤔",
  "😮", "😢", "😔", "😟", "👍", "👎", "👌", "👏", "🙌", "💪",
  "❤️", "💖", "💯", "✨", "🎉", "🎊", "🪔", "🌸", "🌺", "🌼",
  "🥻", "👗", "💍", "🎁", "🛍️", "📦", "🚚", "✅", "❌", "⭐",
];

/** Puts text at the cursor in a textarea and keeps the cursor after it. */
export function insertAtCursor(el: HTMLTextAreaElement | null, value: string, insert: string, maxLength: number) {
  const start = el?.selectionStart ?? value.length;
  const end = el?.selectionEnd ?? value.length;
  const next = (value.slice(0, start) + insert + value.slice(end)).slice(0, maxLength);
  requestAnimationFrame(() => {
    if (!el) return;
    el.focus();
    const pos = Math.min(start + insert.length, next.length);
    el.setSelectionRange(pos, pos);
  });
  return next;
}

/** Smiley button with a small grid of emoji above it. Escape or a click outside closes it. */
export function EmojiButton({
  label,
  open,
  setOpen,
  onPick,
  className = "",
}: {
  label: string;
  open: boolean;
  setOpen: (o: boolean) => void;
  onPick: (e: string) => void;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open, setOpen]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={label}
        aria-expanded={open}
        title={label}
        className={`grid h-11 w-9 shrink-0 place-items-center text-muted transition-colors hover:text-maroon ${open ? "text-maroon" : ""} ${className}`}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
          <circle cx="12" cy="12" r="9" />
          <path d="M8.5 14.5a4.5 4.5 0 0 0 7 0" />
          <path d="M9 9.5h.01M15 9.5h.01" strokeWidth="2.4" />
        </svg>
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={label}
          className="absolute bottom-full left-0 z-10 mb-2 grid w-[272px] grid-cols-8 gap-0.5 border border-line bg-ivory p-2 shadow-[0_18px_40px_-18px_rgb(23_18_15/0.45)]"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              setOpen(false);
            }
          }}
        >
          {EMOJI.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => onPick(e)}
              className="grid h-8 w-8 place-items-center rounded text-[19px] leading-none transition-colors hover:bg-sand focus-visible:bg-sand"
              aria-label={e}
            >
              {e}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── Attaching files ───────────────────────── */

export type FileError = "type" | "size" | "count";

/**
 * Re-draws a photo at up to 2000px as JPEG: phone photos shrink from several MB to a few hundred KB,
 * and the hidden details a camera stores (including the GPS location) are left behind.
 */
async function shrinkPhoto(file: File): Promise<File> {
  const big = file.type === "image/png" ? file.size > 2 * 1024 * 1024 : true;
  if (!big || typeof createImageBitmap === "undefined") return file;
  try {
    const img = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 2000 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#fff"; // transparent PNG areas become white, not black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

/** Checks type and count, shrinks photos, then checks size. Returns the files to add, or why not. */
export async function prepareFiles(incoming: File[], already: File[]): Promise<{ files: File[]; error?: FileError }> {
  const allowed = incoming.filter((f) => FILE_ACCEPT.split(",").includes(f.type));
  let error: FileError | undefined = allowed.length < incoming.length ? "type" : undefined;
  let picked = allowed;
  if (already.length + picked.length > MAX_FILES) {
    picked = picked.slice(0, Math.max(0, MAX_FILES - already.length));
    error = "count";
  }
  const ready = await Promise.all(picked.map((f) => (f.type === "application/pdf" ? f : shrinkPhoto(f))));
  const out: File[] = [];
  let total = already.reduce((n, f) => n + f.size, 0);
  for (const f of ready) {
    if (f.size > MAX_FILE || total + f.size > MAX_TOTAL) {
      error = "size";
      continue;
    }
    total += f.size;
    out.push(f);
  }
  return { files: out, error };
}

/** Paperclip button with its hidden file input. */
export function AttachButton({ label, onFiles, disabled }: { label: string; onFiles: (f: File[]) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={disabled}
        aria-label={label}
        title={label}
        className="grid h-11 w-9 shrink-0 place-items-center text-muted transition-colors hover:text-maroon disabled:opacity-40"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m20.5 11.5-8.2 8.2a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8" />
        </svg>
      </button>
      <input
        ref={input}
        type="file"
        accept={FILE_ACCEPT}
        multiple
        hidden
        onChange={(e) => {
          onFiles(Array.from(e.target.files ?? []));
          e.target.value = ""; // the same file can be picked again after removing it
        }}
      />
    </>
  );
}

/** Object URLs for local previews, released when the files change or the component goes away. */
function usePreviews(files: File[]) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const next = files.map((f) => (f.type.startsWith("image/") ? URL.createObjectURL(f) : ""));
    setUrls(next);
    return () => next.forEach((u) => u && URL.revokeObjectURL(u));
  }, [files]);
  return urls;
}

function PdfIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M6 2.5h8l4.5 4.5v14.5H6Z" />
      <path d="M14 2.5V7h4.5" />
      <text x="12" y="17.5" textAnchor="middle" fontSize="5.2" fontWeight="700" fill="currentColor" stroke="none">PDF</text>
    </svg>
  );
}

/** Files waiting to be sent, above the message box. */
export function PendingFiles({ files, onRemove, removeLabel }: { files: File[]; onRemove: (i: number) => void; removeLabel: (name: string) => string }) {
  const urls = usePreviews(files);
  if (!files.length) return null;
  return (
    <ul className="flex gap-2 overflow-x-auto px-4 pt-3 [scrollbar-width:none]">
      {files.map((f, i) => (
        <li key={`${f.name}-${f.size}-${i}`} className="relative flex shrink-0 items-center gap-2 border border-line bg-ivory p-1.5 pr-7">
          {urls[i] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={urls[i]} alt="" className="h-10 w-10 object-cover" />
          ) : (
            <PdfIcon className="h-10 w-8 text-maroon" />
          )}
          <span className="max-w-[110px]">
            <span className="block truncate text-[11.5px]">{f.name}</span>
            <span className="block text-[10.5px] text-muted">{fileSize(f.size)}</span>
          </span>
          <button
            type="button"
            onClick={() => onRemove(i)}
            aria-label={removeLabel(f.name)}
            className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full text-muted hover:bg-sand hover:text-ink"
          >
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function DownloadIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />
    </svg>
  );
}

/** Files in a sent message: photo thumbnails that open full size, and PDF cards that download. */
export function MessageFiles({ files, local, align = "start", downloadLabel }: { files: ChatFile[]; local?: string[]; align?: "start" | "end"; downloadLabel: string }) {
  return (
    <ul className={`mt-1.5 flex max-w-[82%] flex-wrap gap-1.5 ${align === "end" ? "justify-end" : ""}`}>
      {files.map((f, i) => {
        const href = local?.[i] || fileUrl(f);
        return (
          <li key={f.id}>
            {isImage(f.ext) ? (
              <span className="group/file relative block">
                <a href={href} target="_blank" rel="noopener" className="block overflow-hidden border border-line bg-sand" title={f.name}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={href} alt={f.name} loading="lazy" className="h-28 w-28 object-cover transition-transform duration-500 hover:scale-105" />
                </a>
                {/* Save the photo (opening it only shows it) */}
                <a
                  href={local?.[i] || `${fileUrl(f)}?download=1`}
                  download={f.name}
                  aria-label={`${downloadLabel} ${f.name}`}
                  title={`${downloadLabel} ${f.name}`}
                  className="absolute bottom-1.5 right-1.5 grid h-7 w-7 place-items-center rounded-full bg-ink/70 text-ivory shadow transition-colors hover:bg-maroon sm:opacity-0 sm:group-hover/file:opacity-100 sm:focus:opacity-100"
                >
                  <DownloadIcon className="h-3.5 w-3.5" />
                </a>
              </span>
            ) : (
              <a href={href} download={f.name} className="flex w-52 items-center gap-2.5 border border-line bg-ivory p-2 transition-colors hover:border-maroon" title={`${downloadLabel} ${f.name}`}>
                <PdfIcon className="h-10 w-8 shrink-0 text-maroon" />
                <span className="min-w-0">
                  <span className="block truncate text-[12.5px]">{f.name}</span>
                  <span className="block text-[11px] text-muted">{fileSize(f.size)} · {downloadLabel}</span>
                </span>
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Drag-and-drop onto an element. Returns whether files are being dragged over it, for an overlay. */
export function useFileDrop(ref: RefObject<HTMLElement | null>, onFiles: (f: File[]) => void, enabled = true) {
  const [over, setOver] = useState(false);
  const cb = useRef(onFiles);
  cb.current = onFiles;
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth++;
      setOver(true);
    };
    const leave = () => {
      depth = Math.max(0, depth - 1);
      if (!depth) setOver(false);
    };
    const overFn = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setOver(false);
      cb.current(Array.from(e.dataTransfer?.files ?? []));
    };
    el.addEventListener("dragenter", enter);
    el.addEventListener("dragleave", leave);
    el.addEventListener("dragover", overFn);
    el.addEventListener("drop", drop);
    return () => {
      el.removeEventListener("dragenter", enter);
      el.removeEventListener("dragleave", leave);
      el.removeEventListener("dragover", overFn);
      el.removeEventListener("drop", drop);
    };
  }, [ref, enabled]);
  return over;
}

/** Pasted images (screenshots) from a paste event, if any. */
export const pastedFiles = (e: ClipboardEvent) => Array.from(e.clipboardData.files ?? []);
