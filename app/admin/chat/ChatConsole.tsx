"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatINR } from "@/lib/format";

type Thread = { id: string; name: string; email: string | null; status: string; unread: number; page: string | null; lastMessageAt: string; preview: string };
type Msg = {
  id: string;
  sender: "VISITOR" | "BOT" | "AGENT";
  body: string;
  meta: { products?: { name: string; slug: string; price: number }[] } | null;
  createdAt: string;
};

const ago = (iso: string) => {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
};
const STATUS: Record<string, string> = { OPEN: "bg-sand text-ink", WAITING: "bg-marigold text-ink", CLOSED: "bg-line/60 text-muted" };

async function post(body: object) {
  const res = await fetch("/api/admin/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Request failed");
  return res.json();
}

// initialThread: opened from a notification link (/admin/chat?thread=…).
export function ChatConsole({ initialThread = null }: { initialThread?: string | null }) {
  const [threads, setThreads] = useState<Thread[]>([]);
  const [active, setActive] = useState<string | null>(initialThread);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const last = useRef<string | null>(null);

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
      const base = reset ? [] : prev;
      const ids = new Set(base.map((m) => m.id));
      const next = [...base, ...incoming.filter((m) => !ids.has(m.id))];
      last.current = next.at(-1)?.createdAt ?? last.current;
      return next;
    });
    if (incoming.some((m) => m.sender !== "AGENT")) post({ action: "read", threadId: id }).catch(() => {});
  }, []);

  useEffect(() => {
    loadThreads();
    const id = setInterval(() => document.visibilityState === "visible" && loadThreads(), 5000);
    return () => clearInterval(id);
  }, [loadThreads]);

  useEffect(() => {
    if (!active) return;
    loadMessages(active, true);
    const id = setInterval(() => document.visibilityState === "visible" && loadMessages(active), 3000);
    return () => clearInterval(id);
  }, [active, loadMessages]);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages]);

  const current = threads.find((t) => t.id === active);
  const waiting = threads.filter((t) => t.status === "WAITING").length;

  const reply = async () => {
    if (!active || !text.trim()) return;
    setSending(true);
    setError("");
    try {
      const { message } = await post({ action: "reply", threadId: active, body: text });
      setMessages((m) => [...m, message]);
      last.current = message.createdAt;
      setText("");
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
          <span className="text-sm font-medium">Conversations</span>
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
                  <span className="truncate text-xs text-muted">{t.preview}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      {/* Conversation */}
      <section className={`flex min-h-0 flex-col ${active ? "" : "max-md:hidden"}`}>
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
                  <p
                    className={`max-w-[75%] whitespace-pre-line px-3.5 py-2.5 text-sm leading-relaxed ${
                      m.sender === "AGENT" ? "bg-maroon text-ivory" : m.sender === "BOT" ? "border border-dashed border-line bg-ivory text-ink/80" : "border border-line bg-ivory"
                    }`}
                  >
                    {m.body}
                  </p>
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
            </div>

            <form
              className="flex items-end gap-3 border-t border-line bg-ivory px-5 py-4"
              onSubmit={(e) => {
                e.preventDefault();
                reply();
              }}
            >
              <label htmlFor="agent-reply" className="sr-only">Reply</label>
              <textarea
                id="agent-reply"
                rows={2}
                maxLength={2000}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    reply();
                  }
                }}
                placeholder="Write a reply… (Enter to send, Shift+Enter for a new line)"
                className="input flex-1 resize-none"
              />
              <button type="submit" className="btn btn-primary" disabled={sending || !text.trim()}>{sending ? "Sending…" : "Send"}</button>
            </form>
            {error && <p className="px-5 pb-3 text-xs text-maroon">{error}</p>}
          </>
        )}
      </section>
    </div>
  );
}
