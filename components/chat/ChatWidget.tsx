"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ProductImage } from "@/components/PatolaArt";
import { getLenis } from "@/components/motion/MotionRoot";
import { usePrefs } from "@/components/prefs/PrefsProvider";
import { useCart } from "@/components/cart/CartProvider";
import type { DictKey } from "@/lib/i18n";
import { useChatSocket } from "./useChatSocket";
import { AttachButton, DownloadIcon, EmojiButton, insertAtCursor, MessageFiles, pastedFiles, PendingFiles, prepareFiles, useFileDrop, type ChatFile, type FileError } from "./ChatExtras";

type Msg = {
  id: string;
  sender: "VISITOR" | "BOT" | "AGENT";
  body: string;
  meta: { products?: { name: string; slug: string; price: number; image?: string }[]; files?: ChatFile[]; edited?: string } | null;
  createdAt: string;
  pending?: boolean;
  local?: string[]; // previews of files still uploading
};

const FILE_ERRORS: Record<FileError, DictKey> = { type: "chat.fileType", size: "chat.fileSize", count: "chat.fileMax" };

const QUICK: [intent: string, key: DictKey][] = [
  ["track", "chat.q.track"],
  ["ship", "chat.q.ship"],
  ["returns", "chat.q.returns"],
  ["budget", "chat.q.budget"],
  ["care", "chat.q.care"],
  ["human", "chat.q.human"],
];

type LiveEvent =
  | { type: "hello" }
  | { type: "messages"; threadId: string; messages: Msg[]; agent: boolean }
  | { type: "typing"; threadId: string; from: "VISITOR" | "AGENT" }
  | { type: "edited"; threadId: string; message: Msg }
  | { type: "deleted"; threadId: string; ids: string[] }
  | { type: "threadDeleted"; threadId: string };

const STARTED = "gp_chat_started";
const SEEN = "gp_chat_seen";

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

function Mark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 30 30" className={className} aria-hidden>
      <path d="M15 1 29 15 15 29 1 15Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M15 7.5 22.5 15 15 22.5 7.5 15Z" fill="var(--color-marigold)" />
      <path d="M15 12.5 17.5 15 15 17.5 12.5 15Z" fill="currentColor" />
    </svg>
  );
}

// Chat needs an account. Signed-out visitors see a sign-in / create-account card instead of the message box.
export function ChatWidget({ signedIn = false, whatsapp = null }: { signedIn?: boolean; whatsapp?: string | null }) {
  const { t, money } = usePrefs();
  const pathname = usePathname();
  const { drawerOpen } = useCart(); // keep the launcher off the bag drawer's buttons
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [agent, setAgent] = useState(false);
  const [authed, setAuthed] = useState(signedIn);
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState("");
  const [unread, setUnread] = useState(0);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const emojiRef = useRef(emojiOpen);
  emojiRef.current = emojiOpen;
  const windowRef = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const last = useRef<string | null>(null);
  const [agentTyping, setAgentTyping] = useState(false);
  const [menu, setMenu] = useState(false); // header "⋯" menu: download the chat / its files
  const menuRef = useRef<HTMLDivElement>(null);
  const openRef = useRef(open);
  openRef.current = open;
  const sending = useRef(false);
  const typingTimer = useRef(0);
  const lastTypingSent = useRef(0);

  const merge = useCallback((incoming: Msg[]) => {
    if (!incoming.length) return;
    setMessages((prev) => {
      const ids = new Set(prev.map((m) => m.id));
      const next = [...prev.filter((m) => !m.pending), ...incoming.filter((m) => !ids.has(m.id))];
      next.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      last.current = next.at(-1)?.createdAt ?? last.current;
      return next;
    });
  }, []);

  const poll = useCallback(async () => {
    const q = last.current ? `?after=${encodeURIComponent(last.current)}` : "";
    const res = await fetch(`/api/chat${q}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return [] as Msg[];
    const data: { messages: Msg[]; agent: boolean; signedIn?: boolean } = await res.json();
    if (typeof data.signedIn === "boolean") setAuthed(data.signedIn);
    setAgent(data.agent);
    merge(data.messages);
    return data.messages;
  }, [merge]);

  // Signing in or out re-renders the layout with the new value. Signed out, nothing from the last
  // person's conversation stays on screen.
  useEffect(() => setAuthed(signedIn), [signedIn]);
  useEffect(() => {
    if (!menu) return;
    const away = (e: PointerEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(false);
    addEventListener("pointerdown", away);
    return () => removeEventListener("pointerdown", away);
  }, [menu]);
  useEffect(() => {
    if (!open) setMenu(false);
  }, [open]);
  useEffect(() => {
    if (authed) return;
    setMessages([]);
    setFiles([]);
    setUnread(0);
    setAgent(false);
    last.current = null;
  }, [authed]);

  // Live updates over WebSocket: staff replies and "typing…" arrive the moment they happen.
  const live = useChatSocket<LiveEvent>({
    ticketUrl: "/api/chat/ticket",
    enabled: authed, // the ticket is empty until this customer has a conversation; sending restarts it
    onEvent: (e) => {
      if (e.type === "typing" && e.from === "AGENT") {
        setAgentTyping(true);
        clearTimeout(typingTimer.current);
        typingTimer.current = window.setTimeout(() => setAgentTyping(false), 4000);
      } else if (e.type === "edited") {
        // The team corrected a reply
        setMessages((prev) => prev.map((m) => (m.id === e.message.id ? e.message : m)));
      } else if (e.type === "deleted") {
        setMessages((prev) => prev.filter((m) => !e.ids.includes(m.id)));
      } else if (e.type === "threadDeleted") {
        // The team removed the conversation: start fresh (the next message opens a new one)
        setMessages([]);
        setUnread(0);
        last.current = null;
      } else if (e.type === "messages") {
        // Our own send gets its reply from the POST (with the short "typing" pause), not from here.
        if (sending.current && !e.messages.some((m) => m.sender === "AGENT")) return;
        if (e.messages.some((m) => m.sender === "AGENT")) setAgentTyping(false);
        setAgent(e.agent);
        merge(e.messages);
        if (!openRef.current) setUnread((u) => u + e.messages.filter((m) => m.sender === "AGENT").length);
      }
    },
  });

  // Open: load history. Poll every 4s only while the live connection is down.
  useEffect(() => {
    if (!open) return;
    localStorage.setItem(SEEN, new Date().toISOString());
    setUnread(0);
    poll();
    if (live.connected) return;
    const id = setInterval(() => document.visibilityState === "visible" && poll(), 4000);
    return () => clearInterval(id);
  }, [open, poll, live.connected]);

  // Closed: count staff replies since the window was last open (also on page load and on a new device),
  // for the badge on the launcher. Live replies then add to it; without a live connection, re-check every 25s.
  useEffect(() => {
    if (open || !authed) return;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const res = await fetch(`/api/chat?after=${encodeURIComponent(localStorage.getItem(SEEN) ?? "")}`, { cache: "no-store" }).catch(() => null);
      if (!res?.ok) return;
      const data: { messages: Msg[] } = await res.json();
      setUnread(data.messages.filter((m) => m.sender === "AGENT").length);
    };
    check();
    if (live.connected) return;
    const id = setInterval(check, 25000);
    return () => clearInterval(id);
  }, [open, live.connected, authed]);

  // Keep the newest message in view
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [messages, typing, agentTyping, open]);

  // Focus, Escape, and pause smooth-scrolling behind the full-screen phone view
  useEffect(() => {
    if (!open) return;
    const phone = matchMedia("(max-width: 639px)").matches;
    if (phone) getLenis()?.stop();
    setTimeout(() => input.current?.focus(), 250);
    // Escape closes the emoji grid first, then the chat.
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && (emojiRef.current ? setEmojiOpen(false) : setOpen(false));
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("keydown", onKey);
      if (phone) getLenis()?.start();
    };
  }, [open]);

  const addFiles = async (incoming: File[]) => {
    if (!incoming.length) return;
    const { files: ok, error: why } = await prepareFiles(incoming, files);
    setFiles((f) => [...f, ...ok]);
    setError(why ? t(FILE_ERRORS[why]) : "");
    input.current?.focus();
  };
  const dragging = useFileDrop(windowRef, addFiles, open && authed);

  // Quick questions pass their own text and never carry the files waiting in the box.
  const send = async (body: string, intent?: string) => {
    body = body.trim();
    const attach = intent ? [] : files;
    if ((!body && !attach.length) || typing || !authed) return;
    setError("");
    setEmojiOpen(false);
    if (!intent) {
      setText("");
      setFiles([]);
    }
    const local = attach.map((f) => (f.type.startsWith("image/") ? URL.createObjectURL(f) : ""));
    const temp: Msg = {
      id: `tmp-${Date.now()}`,
      sender: "VISITOR",
      body,
      meta: attach.length
        ? { files: attach.map((f, i) => ({ id: `tmp${i}`, ext: f.type === "application/pdf" ? "pdf" : "jpg", name: f.name, size: f.size })) }
        : null,
      createdAt: new Date().toISOString(),
      pending: true,
      local,
    };
    setMessages((m) => [...m, temp]);
    setTyping(true);
    sending.current = true;
    const t0 = Date.now();
    try {
      let req: RequestInit;
      if (attach.length) {
        const form = new FormData();
        form.set("body", body);
        form.set("page", pathname);
        attach.forEach((f) => form.append("file", f, f.name));
        req = { method: "POST", body: form };
      } else {
        req = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body, intent, page: pathname }) };
      }
      const res = await fetch("/api/chat", req);
      const data = await res.json();
      if (res.status === 401) setAuthed(false);
      if (!res.ok) throw new Error(data.error || t("chat.error"));
      localStorage.setItem(STARTED, "1");
      live.restart(); // the first message creates the conversation: connect now
      // A short pause reads as the assistant "typing", rather than an instant wall of text.
      await new Promise((r) => setTimeout(r, Math.max(0, 650 - (Date.now() - t0))));
      setAgent(data.agent);
      merge(data.messages);
    } catch (e) {
      setMessages((m) => m.filter((x) => x.id !== temp.id));
      if (!intent) {
        setText(body);
        setFiles(attach);
      }
      setError(e instanceof Error ? e.message : t("chat.error"));
    } finally {
      setTyping(false);
      sending.current = false;
      setTimeout(() => local.forEach((u) => u && URL.revokeObjectURL(u)), 60_000); // the stored copy has replaced it by then
    }
  };

  // Tell staff the visitor is typing (at most every 2s).
  const signalTyping = () => {
    if (!live.connected || Date.now() - lastTypingSent.current < 2000) return;
    lastTypingSent.current = Date.now();
    live.send({ type: "typing" });
  };

  const who = (s: Msg["sender"]) => (s === "AGENT" ? t("chat.team") : s === "BOT" ? t("chat.bot") : t("chat.you"));

  return (
    <div className="print:hidden">
      {/* Window */}
      <section
        ref={windowRef}
        role="dialog"
        aria-label={t("chat.open")}
        aria-hidden={!open}
        inert={!open}
        className={`fixed inset-0 z-[70] flex flex-col bg-ivory shadow-[0_30px_80px_-30px_rgb(23_18_15/0.55)] transition-[opacity,transform] duration-500 ease-[var(--ease-out-expo)] sm:inset-auto sm:bottom-24 sm:right-5 sm:h-[min(600px,calc(100svh-190px))] sm:w-[390px] sm:origin-bottom-right sm:border sm:border-line ${
          open ? "translate-y-0 scale-100 opacity-100" : "pointer-events-none translate-y-6 opacity-0 sm:translate-y-3 sm:scale-95"
        }`}
      >
        <header className="flex items-center gap-3 bg-maroon px-5 py-4 text-ivory">
          <span className="relative grid h-10 w-10 place-items-center rounded-full bg-ivory/10">
            <Mark className="h-5 w-5" />
            <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-maroon bg-[#5fd39b]" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-xl leading-none">{t("chat.title")}</p>
            <p className="mt-1 truncate text-[12px] text-ivory/70">{agent ? t("chat.agent") : t("chat.status")}</p>
          </div>
          {authed && messages.some((m) => !m.pending) && (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenu((v) => !v)}
                aria-label={t("chat.menu")}
                aria-expanded={menu}
                aria-haspopup="menu"
                title={t("chat.menu")}
                className="grid h-9 w-9 place-items-center rounded-full transition-colors hover:bg-ivory/10"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" /></svg>
              </button>
              {menu && (
                <div role="menu" className="absolute right-0 top-11 z-30 w-60 border border-line bg-ivory py-1.5 text-ink shadow-[0_18px_40px_-18px_rgb(23_18_15/0.45)]">
                  <a role="menuitem" href="/api/chat/export?format=txt" download onClick={() => setMenu(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-[13px] transition-colors hover:bg-paper">
                    <DownloadIcon className="h-4 w-4 text-maroon" />
                    {t("chat.exportChat")}
                  </a>
                  {messages.some((m) => !!(m.meta as { files?: unknown[] } | null)?.files?.length) ? (
                    <a role="menuitem" href="/api/chat/export?format=zip" download onClick={() => setMenu(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-[13px] transition-colors hover:bg-paper">
                      <DownloadIcon className="h-4 w-4 text-maroon" />
                      {t("chat.exportFiles")}
                    </a>
                  ) : (
                    <p className="px-4 py-2.5 text-[12px] text-muted">{t("chat.noFiles")}</p>
                  )}
                </div>
              )}
            </div>
          )}
          <button type="button" onClick={() => setOpen(false)} aria-label={t("chat.close")} className="grid h-9 w-9 place-items-center rounded-full transition-colors hover:bg-ivory/10">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </header>

        {dragging && (
          <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center border-2 border-dashed border-maroon bg-ivory/90 p-8 text-center font-display text-2xl text-maroon">
            {t("chat.drop")}
          </div>
        )}

        <div ref={list} className="flex-1 space-y-4 overflow-y-auto px-4 py-5" data-lenis-prevent aria-live="polite">
          {/* Welcome (not stored) */}
          <div className="flex gap-2.5">
            <span className="mt-auto grid h-7 w-7 shrink-0 place-items-center rounded-full bg-maroon text-ivory"><Mark className="h-3.5 w-3.5" /></span>
            <p className="max-w-[80%] rounded-[14px] rounded-bl-[4px] border border-line bg-paper px-3.5 py-2.5 text-[13.5px] leading-relaxed">{t("chat.welcome")}</p>
          </div>

          {messages.map((m) =>
            m.sender === "VISITOR" ? (
              <div key={m.id} className={`flex flex-col items-end ${m.pending ? "opacity-70" : ""}`}>
                {m.body && <p className="max-w-[80%] whitespace-pre-line break-words rounded-[14px] rounded-br-[4px] bg-maroon px-3.5 py-2.5 text-[13.5px] leading-relaxed text-ivory">{m.body}</p>}
                {!!m.meta?.files?.length && <MessageFiles files={m.meta.files} local={m.local} align="end" downloadLabel={t("chat.download")} />}
                <span className="mt-1 text-[12px] text-muted">{time(m.createdAt)}</span>
              </div>
            ) : (
              <div key={m.id} className="flex gap-2.5">
                <span className={`mt-auto mb-5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-[12px] ${m.sender === "AGENT" ? "bg-teal text-ivory" : "bg-maroon text-ivory"}`}>
                  {m.sender === "AGENT" ? "GP" : <Mark className="h-3.5 w-3.5" />}
                </span>
                <div className="min-w-0 max-w-[82%]">
                  {m.body && <p className="whitespace-pre-line break-words rounded-[14px] rounded-bl-[4px] border border-line bg-paper px-3.5 py-2.5 text-[13.5px] leading-relaxed">{m.body}</p>}
                  {!!m.meta?.files?.length && <MessageFiles files={m.meta.files} downloadLabel={t("chat.download")} />}
                  {!!m.meta?.products?.length && (
                    <ul className="mt-2 space-y-2">
                      {m.meta.products.map((p) => (
                        <li key={p.slug}>
                          <Link href={`/product/${p.slug}`} onClick={() => matchMedia("(max-width: 639px)").matches && setOpen(false)} className="group flex items-center gap-3 border border-line bg-ivory p-2 transition-colors hover:border-maroon">
                            <span className="h-14 w-11 shrink-0 overflow-hidden bg-sand">
                              <ProductImage src={p.image} name={p.name} seed={p.slug} className="h-full w-full" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="line-clamp-2 text-[12.5px] leading-snug text-maroon group-hover:text-ink">{p.name}</span>
                              <span className="mt-0.5 block text-[12px] text-muted">{money(p.price)}</span>
                            </span>
                            <span className="pr-1 text-maroon transition-transform group-hover:translate-x-0.5" aria-hidden>→</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                  <span className="mt-1 block text-[12px] text-muted">{who(m.sender)} · {time(m.createdAt)}{m.meta?.edited ? ` · ${t("chat.edited")}` : ""}</span>
                </div>
              </div>
            ),
          )}

          {(typing || agentTyping) && (
            <div className="flex gap-2.5" aria-label={t("chat.typing")}>
              {agentTyping && !typing ? (
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-teal text-[12px] text-ivory">GP</span>
              ) : (
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-maroon text-ivory"><Mark className="h-3.5 w-3.5" /></span>
              )}
              <span className="flex items-center gap-1 rounded-[14px] rounded-bl-[4px] border border-line bg-paper px-4 py-3">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-maroon/60" style={{ animationDelay: `${i * 120}ms` }} />
                ))}
              </span>
            </div>
          )}
        </div>

        {!authed ? (
          <div className="border-t border-line bg-paper px-5 py-5">
            <p className="font-display text-2xl leading-none">{t("chat.loginTitle")}</p>
            <p className="mt-2 text-[13px] leading-relaxed text-ink/75">{t("chat.loginBody")}</p>
            {/* Stacked full-width: side by side, the longer label wraps in this narrow panel (worse in Hindi/Gujarati). */}
            <div className="mt-4 grid gap-2">
              <Link href={`/account/login?next=${encodeURIComponent(pathname)}`} onClick={() => setOpen(false)} className="btn btn-primary btn-sm w-full justify-center whitespace-nowrap py-3">
                {t("chat.signIn")}
              </Link>
              <Link href={`/account/register?next=${encodeURIComponent(pathname)}`} onClick={() => setOpen(false)} className="btn btn-outline btn-sm w-full justify-center whitespace-nowrap py-3">
                {t("chat.createAccount")}
              </Link>
            </div>
          </div>
        ) : (
          <>
        {/* Quick questions */}
          <div className="flex gap-2 overflow-x-auto border-t border-line px-4 py-3 [scrollbar-width:none]" data-lenis-prevent>
            {QUICK.map(([intent, key]) => (
              <button
                key={intent}
                type="button"
                disabled={typing}
                onClick={() => send(t(key), intent)}
                className="shrink-0 rounded-full border border-maroon/30 px-3.5 py-1.5 text-[12px] whitespace-nowrap text-maroon transition-colors hover:bg-maroon hover:text-ivory disabled:opacity-50"
              >
                {t(key)}
              </button>
            ))}
          </div>
  
          <div className="border-t border-line bg-paper">
          <PendingFiles files={files} onRemove={(i) => setFiles((f) => f.filter((_, j) => j !== i))} removeLabel={(name) => t("chat.removeFile", { name })} />
          <form
            className="flex items-end gap-1 px-3 py-3"
            onSubmit={(e) => {
              e.preventDefault();
              send(text);
            }}
          >
            <AttachButton label={t("chat.attach")} onFiles={addFiles} disabled={typing || files.length >= 3} />
            <EmojiButton label={t("chat.emoji")} open={emojiOpen} setOpen={setEmojiOpen} onPick={(e) => setText((v) => insertAtCursor(input.current, v, e, 1000))} />
            <label htmlFor="chat-input" className="sr-only">{t("chat.ph")}</label>
            <textarea
              ref={input}
              id="chat-input"
              rows={1}
              maxLength={1000}
              value={text}
              placeholder={t("chat.ph")}
              onChange={(e) => {
                setText(e.target.value);
                signalTyping();
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(text);
                }
              }}
              onPaste={(e) => {
                const pasted = pastedFiles(e);
                if (pasted.length) {
                  e.preventDefault();
                  addFiles(pasted);
                }
              }}
              className="ml-1 max-h-28 min-h-11 min-w-0 flex-1 resize-none border border-line bg-ivory px-3.5 py-2.5 text-[14px] outline-none transition-colors focus:border-maroon"
            />
            <button type="submit" disabled={(!text.trim() && !files.length) || typing} aria-label={t("chat.send")} className="grid h-11 w-11 shrink-0 place-items-center bg-maroon text-ivory transition-colors hover:bg-ink disabled:opacity-40">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden><path d="M4 12 20 4l-6 16-2.5-6.5L4 12Z" /></svg>
            </button>
          </form>
          </div>
          </>
        )}
        {error ? (
          <p className="bg-paper px-4 pb-3 text-[12px] text-maroon" role="alert">{error}</p>
        ) : (
          <p className="bg-paper px-4 pb-3 text-[12px] text-muted">{t("chat.privacy")}</p>
        )}
      </section>

      {/* WhatsApp, above the chat button (only when STORE_WHATSAPP is set) */}
      {whatsapp && !open && (
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t("chat.whatsapp")}
          title={t("chat.whatsapp")}
          className={`fixed bottom-[72px] right-4 z-[71] grid h-11 w-11 place-items-center rounded-full bg-[#1f8f4e] sm:bottom-[84px] sm:right-5 sm:h-12 sm:w-12 text-white shadow-[0_14px_34px_-12px_rgb(20_80_45/0.7)] transition-[transform,opacity] duration-300 hover:-translate-y-0.5 ${drawerOpen ? "pointer-events-none translate-y-24 opacity-0" : ""}`}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <path d="M12 2.5a9.5 9.5 0 0 0-8.2 14.3L2.5 21.5l4.8-1.3A9.5 9.5 0 1 0 12 2.5Zm0 17.3a7.8 7.8 0 0 1-4-1.1l-.3-.2-2.8.8.8-2.8-.2-.3A7.8 7.8 0 1 1 12 19.8Zm4.3-5.8c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.5.1l-.7.9c-.1.2-.3.2-.5.1a6.4 6.4 0 0 1-3.2-2.8c-.2-.4.2-.4.7-1.3.1-.1 0-.3 0-.4l-.7-1.7c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 0 0-.7.3 2.8 2.8 0 0 0-.9 2.1 4.9 4.9 0 0 0 1 2.6 11.2 11.2 0 0 0 4.3 3.8c1.6.7 2.2.7 3 .6.5-.1 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1l-.4-.2Z" />
          </svg>
        </a>
      )}

      {/* Launcher: a round icon, so it covers less of the page than the old "Chat with us" pill */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? t("chat.close") : unread > 0 ? `${t("chat.open")} (${unread})` : t("chat.open")}
        title={t("chat.open")}
        className={`fixed bottom-4 right-4 z-[71] grid h-12 w-12 place-items-center sm:bottom-5 sm:right-5 sm:h-14 sm:w-14 rounded-full bg-maroon text-ivory shadow-[0_14px_34px_-12px_rgb(76_13_19/0.7)] transition-[transform,background-color] duration-300 hover:-translate-y-0.5 hover:bg-ink ${open ? "max-sm:hidden" : ""} ${drawerOpen && !open ? "pointer-events-none translate-y-24 opacity-0" : ""}`}
      >
        <span className="relative grid h-5 w-5 place-items-center">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`absolute transition-all duration-300 ${open ? "rotate-90 opacity-0" : ""}`}>
            <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
            <path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01" strokeWidth="2.2" />
          </svg>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden className={`absolute transition-all duration-300 ${open ? "" : "-rotate-90 opacity-0"}`}>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
          {/* New replies from the team, on top of the chat icon */}
          {unread > 0 && !open && (
            <span className="absolute -left-2.5 -top-3 grid h-5 min-w-5 place-items-center" aria-hidden>
              <span className="absolute inset-0 animate-ping rounded-full bg-[#e0362c] opacity-60" />
              <span className="relative grid h-5 min-w-5 place-items-center rounded-full bg-[#e0362c] px-1 text-[12px] font-bold leading-none text-white ring-2 ring-ivory">
                {unread > 9 ? "9+" : unread}
              </span>
            </span>
          )}
        </span>
      </button>
    </div>
  );
}
