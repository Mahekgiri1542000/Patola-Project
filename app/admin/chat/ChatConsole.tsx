"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatINR } from "@/lib/format";
import { useChatSocket } from "@/components/chat/useChatSocket";
import { AttachButton, DownloadIcon, EmojiButton, insertAtCursor, MessageFiles, pastedFiles, PendingFiles, prepareFiles, useFileDrop, type ChatFile, type FileError } from "@/components/chat/ChatExtras";

const FILE_ERRORS: Record<FileError, string> = {
  type: "Only JPG, PNG, WebP or PDF files can be sent.",
  size: "Files must be under 5 MB each (9 MB in total).",
  count: "Up to 3 files per message.",
};

type Thread = { id: string; name: string; email: string | null; status: string; unread: number; page: string | null; lastMessageAt: string; preview: string };
type Msg = {
  id: string;
  sender: "VISITOR" | "BOT" | "AGENT";
  body: string;
  meta: { products?: { name: string; slug: string; price: number }[]; files?: ChatFile[] } | null;
  createdAt: string;
};

type LiveEvent =
  | { type: "hello" }
  | { type: "messages"; threadId: string; messages: Msg[]; agent: boolean }
  | { type: "thread"; threadId: string }
  | { type: "typing"; threadId: string; from: "VISITOR" | "AGENT" };

/** Add messages not already shown, in time order. */
const mergeMsgs = (prev: Msg[], incoming: Msg[]) => {
  const ids = new Set(prev.map((m) => m.id));
  const fresh = incoming.filter((m) => !ids.has(m.id));
  return fresh.length ? [...prev, ...fresh].sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : prev;
};

const ago = (iso: string) => {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
};
const STATUS: Record<string, string> = { OPEN: "bg-sand text-ink", WAITING: "bg-marigold text-ink", CLOSED: "bg-line/60 text-muted" };

async function post(body: object | FormData) {
  const res = await fetch(
    "/api/admin/chat",
    body instanceof FormData ? { method: "POST", body } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
  );
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Request failed");
  return res.json();
}

// initialThread: opened from a notification link (/admin/chat?thread=…).
export function ChatConsole({ initialThread = null }: { initialThread?: string | null }) {
  const [threads, setThreads] = useState<Thread[]>([]);
  const [active, setActive] = useState<string | null>(initialThread);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const replyBox = useRef<HTMLTextAreaElement>(null);
  const convo = useRef<HTMLElement>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const last = useRef<string | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;
  const [typingIn, setTypingIn] = useState<Record<string, number>>({}); // threadId → when the customer last typed
  const [, tick] = useState(0);
  const listTimer = useRef(0);
  const lastTypingSent = useRef(0);

  const loadThreads = useCallback(async () => {
    const res = await fetch("/api/admin/chat", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setThreads((await res.json()).threads);
  }, []);

  const loadMessages = useCallback(async (id: string, reset = false) => {
    if (reset) last.current = null;
    const q = last.current ? `&after=${encodeURIComponent(last.current)}` : "";
    const res = await fetch(`/api/admin/chat?thread=${id}${q}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const incoming: Msg[] = (await res.json()).messages;
    setMessages((prev) => {
      const next = mergeMsgs(reset ? [] : prev, incoming);
      last.current = next.at(-1)?.createdAt ?? last.current;
      return next;
    });
    if (incoming.some((m) => m.sender !== "AGENT")) post({ action: "read", threadId: id }).catch(() => {});
  }, []);

  // Live: new messages, list changes and "typing…" arrive over the WebSocket as they happen.
  const live = useChatSocket<LiveEvent>({
    ticketUrl: "/api/admin/chat/ticket",
    enabled: true,
    onEvent: (e) => {
      if (e.type === "typing") {
        if (e.from === "VISITOR") setTypingIn((m) => ({ ...m, [e.threadId]: Date.now() }));
        return;
      }
      if (e.type === "messages") {
        setTypingIn((m) => ({ ...m, [e.threadId]: 0 }));
        if (e.threadId === activeRef.current) {
          setMessages((prev) => {
            const next = mergeMsgs(prev, e.messages);
            last.current = next.at(-1)?.createdAt ?? last.current;
            return next;
          });
          if (e.messages.some((m) => m.sender !== "AGENT")) post({ action: "read", threadId: e.threadId }).catch(() => {});
        }
      }
      // The list (order, previews, unread counts): reload once per burst of events.
      clearTimeout(listTimer.current);
      listTimer.current = window.setTimeout(loadThreads, 250);
    },
  });

  // Poll only while the live connection is down; catch up whenever it (re)connects.
  useEffect(() => {
    loadThreads();
    if (live.connected) return;
    const id = setInterval(() => document.visibilityState === "visible" && loadThreads(), 5000);
    return () => clearInterval(id);
  }, [loadThreads, live.connected]);

  useEffect(() => {
    if (!active) return;
    loadMessages(active, true);
  }, [active, loadMessages]);

  useEffect(() => {
    if (!active) return;
    if (live.connected) {
      loadMessages(active);
      return;
    }
    const id = setInterval(() => document.visibilityState === "visible" && loadMessages(active), 3000);
    return () => clearInterval(id);
  }, [active, loadMessages, live.connected]);

  // "typing…" fades 4s after the last keystroke signal.
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const isTyping = (id: string) => Date.now() - (typingIn[id] ?? 0) < 4000;

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages]);

  const current = threads.find((t) => t.id === active);
  const waiting = threads.filter((t) => t.status === "WAITING").length;

  const addFiles = async (incoming: File[]) => {
    if (!incoming.length) return;
    const { files: ok, error: why } = await prepareFiles(incoming, files);
    setFiles((f) => [...f, ...ok]);
    setError(why ? FILE_ERRORS[why] : "");
    replyBox.current?.focus();
  };
  const dragging = useFileDrop(convo, addFiles, !!active);

  // A different conversation starts with an empty box.
  useEffect(() => {
    setFiles([]);
    setEmojiOpen(false);
  }, [active]);

  const reply = async () => {
    if (!active || (!text.trim() && !files.length)) return;
    setSending(true);
    setError("");
    setEmojiOpen(false);
    try {
      let body: object | FormData = { action: "reply", threadId: active, body: text };
      if (files.length) {
        const form = new FormData();
        form.set("action", "reply");
        form.set("threadId", active);
        form.set("body", text);
        files.forEach((f) => form.append("file", f, f.name));
        body = form;
      }
      const { message } = await post(body);
      setMessages((m) => mergeMsgs(m, [message]));
      last.current = message.createdAt;
      setText("");
      setFiles([]);
      loadThreads();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid h-[calc(100svh-260px)] min-h-[520px] overflow-hidden border border-line bg-paper md:grid-cols-[320px_1fr]">
      {/* Threads */}
      <aside className={`flex min-h-0 flex-col border-line md:border-r ${active ? "max-md:hidden" : ""}`}>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <span className="flex items-center gap-2 text-sm font-medium">
            Conversations
            <span
              className={`flex items-center gap-1 text-[10.5px] font-normal ${live.connected ? "text-[#1f6b35]" : "text-muted"}`}
              title={live.connected ? "New messages appear instantly" : "Live connection down: checking every few seconds"}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${live.connected ? "bg-[#2f9a52]" : "bg-marigold"}`} aria-hidden />
              {live.connected ? "Live" : "Reconnecting…"}
            </span>
          </span>
          {waiting > 0 && <span className="bg-marigold px-2 py-0.5 text-[11px]">{waiting} waiting</span>}
        </div>
        <ul className="flex-1 divide-y divide-line overflow-y-auto">
          {threads.length === 0 && <li className="p-6 text-sm text-muted">No conversations yet. They'll appear here as soon as a visitor writes in.</li>}
          {threads.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => setActive(t.id)}
                className={`block w-full px-4 py-3.5 text-left transition-colors ${active === t.id ? "bg-ivory" : "hover:bg-ivory/60"}`}
              >
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{t.name}</span>
                  {t.unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-maroon px-1 text-[10px] text-ivory">{t.unread}</span>}
                  <span className="text-[11px] text-muted">{ago(t.lastMessageAt)}</span>
                </span>
                <span className="mt-1 flex items-center gap-2">
                  <span className={`px-1.5 py-0.5 text-[9.5px] tracking-[0.08em] uppercase ${STATUS[t.status] ?? ""}`}>{t.status.toLowerCase()}</span>
                  {isTyping(t.id) ? (
                    <span className="truncate text-xs italic text-maroon">typing…</span>
                  ) : (
                    <span className="truncate text-xs text-muted">{t.preview}</span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      {/* Conversation */}
      <section ref={convo} className={`relative flex min-h-0 flex-col ${active ? "" : "max-md:hidden"}`}>
        {dragging && (
          <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center border-2 border-dashed border-maroon bg-ivory/90 text-lg text-maroon">
            Drop photos or a PDF to send
          </div>
        )}
        {!current ? (
          <div className="grid flex-1 place-items-center p-10 text-center text-sm text-muted">Choose a conversation to read and reply.</div>
        ) : (
          <>
            <header className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
              <button type="button" className="text-sm text-maroon md:hidden" onClick={() => setActive(null)}>← Back</button>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{current.name}</p>
                <p className="truncate text-xs text-muted">
                  {current.email ?? "Not signed in"}
                  {current.page && <> · started on <span className="font-mono">{current.page}</span></>}
                </p>
              </div>
              <a href={`/api/chat/export?format=txt&thread=${current.id}`} download className="btn btn-outline btn-sm gap-1.5" title="The whole conversation as a text file">
                <DownloadIcon className="h-3.5 w-3.5" /> Export chat
              </a>
              {messages.some((m) => !!(m.meta as { files?: unknown[] } | null)?.files?.length) && (
                <a href={`/api/chat/export?format=zip&thread=${current.id}`} download className="btn btn-outline btn-sm gap-1.5" title="Every photo and PDF in this chat, plus the transcript, as a .zip">
                  <DownloadIcon className="h-3.5 w-3.5" /> Download files
                </a>
              )}
              {current.status !== "CLOSED" && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={async () => {
                    await post({ action: "close", threadId: current.id }).catch(() => {});
                    loadThreads();
                  }}
                >
                  Mark resolved
                </button>
              )}
            </header>

            <div ref={list} className="flex-1 space-y-3 overflow-y-auto px-5 py-5">
              {messages.map((m) => (
                <div key={m.id} className={`flex flex-col ${m.sender === "AGENT" ? "items-end" : "items-start"}`}>
                  {m.body && (
                    <p
                      className={`max-w-[75%] whitespace-pre-line break-words px-3.5 py-2.5 text-sm leading-relaxed ${
                        m.sender === "AGENT" ? "bg-maroon text-ivory" : m.sender === "BOT" ? "border border-dashed border-line bg-ivory text-ink/80" : "border border-line bg-ivory"
                      }`}
                    >
                      {m.body}
                    </p>
                  )}
                  {!!m.meta?.files?.length && <MessageFiles files={m.meta.files} align={m.sender === "AGENT" ? "end" : "start"} downloadLabel="Download" />}
                  {!!m.meta?.products?.length && (
                    <ul className="mt-1 max-w-[75%] space-y-0.5 text-xs text-muted">
                      {m.meta.products.map((p) => (
                        <li key={p.slug}>
                          ↳ <Link href={`/product/${p.slug}`} target="_blank" className="underline">{p.name}</Link> · {formatINR(p.price)}
                        </li>
                      ))}
                    </ul>
                  )}
                  <span className="mt-1 text-[10.5px] text-muted">
                    {m.sender === "AGENT" ? "You" : m.sender === "BOT" ? "Assistant" : current.name} · {new Date(m.createdAt).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                  </span>
                </div>
              ))}
              {isTyping(current.id) && <p className="text-xs italic text-muted">{current.name} is typing…</p>}
            </div>

            <div className="border-t border-line bg-ivory">
            <PendingFiles files={files} onRemove={(i) => setFiles((f) => f.filter((_, j) => j !== i))} removeLabel={(name) => `Remove ${name}`} />
            <form
              className="flex items-end gap-1 px-4 py-4"
              onSubmit={(e) => {
                e.preventDefault();
                reply();
              }}
            >
              <AttachButton label="Attach a photo or PDF" onFiles={addFiles} disabled={sending || files.length >= 3} />
              <EmojiButton label="Add an emoji" open={emojiOpen} setOpen={setEmojiOpen} onPick={(e) => setText((v) => insertAtCursor(replyBox.current, v, e, 2000))} />
              <label htmlFor="agent-reply" className="sr-only">Reply</label>
              <textarea
                ref={replyBox}
                id="agent-reply"
                rows={2}
                maxLength={2000}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  // Show the customer "typing…" (at most every 2s).
                  if (live.connected && active && Date.now() - lastTypingSent.current > 2000) {
                    lastTypingSent.current = Date.now();
                    live.send({ type: "typing", threadId: active });
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    reply();
                  }
                }}
                onPaste={(e) => {
                  const pasted = pastedFiles(e);
                  if (pasted.length) {
                    e.preventDefault();
                    addFiles(pasted);
                  }
                }}
                placeholder="Write a reply… (Enter to send, Shift+Enter for a new line). Drop or paste photos to attach."
                className="input ml-2 mr-2 min-w-0 flex-1 resize-none"
              />
              <button type="submit" className="btn btn-primary" disabled={sending || (!text.trim() && !files.length)}>{sending ? "Sending…" : "Send"}</button>
            </form>
            </div>
            {error && <p className="px-5 pb-3 text-xs text-maroon">{error}</p>}
          </>
        )}
      </section>
    </div>
  );
}
