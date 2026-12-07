"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "./icons";

type Item = { id: string; type: string; title: string; body: string; href: string; createdAt: string; read: boolean };
export type Counts = { orders: number; returns: number; chats: number };

const POLL_MS = 15_000;
const SOUND_KEY = "gp_admin_sound";

const ICON: Record<string, IconName> = {
  ORDER_NEW: "orders",
  ORDER_CANCELLED: "close",
  RETURN_NEW: "returns",
  STOCK_LOW: "alert",
  CHAT_NEW: "chat",
  CHAT_MESSAGE: "chat",
  CHAT_HANDOFF: "chat",
};
const TONE: Record<string, string> = {
  ORDER_NEW: "bg-[#e3f1e6] text-[#1f6b35]",
  ORDER_CANCELLED: "bg-[#f8e6e4] text-[#8a1c1c]",
  RETURN_NEW: "bg-marigold-soft text-[#7a5300]",
  STOCK_LOW: "bg-marigold-soft text-[#7a5300]",
  CHAT_HANDOFF: "bg-maroon text-ivory",
};

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** Two soft notes, made in the browser (no audio file). Browsers allow it once the admin has clicked on the page. */
let audio: AudioContext | null = null;
function chime() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
    const now = audio.currentTime;
    [880, 1318.5].forEach((f, i) => {
      const o = audio!.createOscillator();
      const g = audio!.createGain();
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0, now + i * 0.13);
      g.gain.linearRampToValueAtTime(0.12, now + i * 0.13 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.13 + 0.5);
      o.connect(g).connect(audio!.destination);
      o.start(now + i * 0.13);
      o.stop(now + i * 0.13 + 0.55);
    });
  } catch {
    /* no sound available */
  }
}

/*
  The bell in the admin top bar. Every 15 seconds (while the tab is visible) it asks the server for new
  notifications; anything new pops up as a toast, plays a chime (can be muted), and shows a desktop
  notification when the admin has allowed those and the tab is in the background.
  It also keeps the sidebar badge counts up to date.
*/
export function NotificationBell({ onCounts }: { onCounts: (c: Counts) => void }) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [toasts, setToasts] = useState<Item[]>([]);
  const [mounted, setMounted] = useState(false); // toasts render into <body> (see below), which only exists in the browser
  useEffect(() => setMounted(true), []);
  const [sound, setSound] = useState(true);
  const [desktop, setDesktop] = useState<NotificationPermission | "unsupported">("default");
  const seen = useRef<Set<string> | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSound(localStorage.getItem(SOUND_KEY) !== "off");
    setDesktop(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
  }, []);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/notifications", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data: { items: Item[]; unread: number; counts: Counts } = await res.json();
    setItems(data.items);
    setUnread(data.unread);
    onCounts(data.counts);

    // The first load only records what's already there; after that, anything unseen and unread is new.
    if (seen.current === null) {
      seen.current = new Set(data.items.map((i) => i.id));
      return;
    }
    const fresh = data.items.filter((i) => !i.read && !seen.current!.has(i.id));
    data.items.forEach((i) => seen.current!.add(i.id));
    if (fresh.length === 0) return;

    setToasts((t) => [...fresh.slice(0, 3), ...t].slice(0, 4));
    if (localStorage.getItem(SOUND_KEY) !== "off") chime();
    if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.visibilityState !== "visible") {
      for (const n of fresh.slice(0, 3)) {
        const note = new Notification(n.title, { body: n.body, tag: n.id, icon: "/favicon.ico" });
        note.onclick = () => {
          window.focus();
          router.push(n.href);
        };
      }
    }
    router.refresh(); // dashboards and lists pick up the new order or chat
  }, [onCounts, router]);

  useEffect(() => {
    void load();
    const id = setInterval(() => document.visibilityState === "visible" && load(), POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  // Toasts leave on their own after 7 seconds.
  useEffect(() => {
    if (toasts.length === 0) return;
    const id = setTimeout(() => setToasts((t) => t.slice(0, -1)), 7000);
    return () => clearTimeout(id);
  }, [toasts]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !panel.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const markRead = async (id?: string) => {
    await fetch("/api/admin/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "read", ...(id && { id }) }),
    }).catch(() => null);
    setItems((list) => list.map((i) => (!id || i.id === id ? { ...i, read: true } : i)));
    setUnread((n) => (id ? Math.max(0, n - (items.find((i) => i.id === id && !i.read) ? 1 : 0)) : 0));
  };

  const openItem = (i: Item) => {
    void markRead(i.id);
    setOpen(false);
    setToasts((t) => t.filter((x) => x.id !== i.id));
    router.push(i.href);
  };

  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    localStorage.setItem(SOUND_KEY, next ? "on" : "off");
    if (next) chime();
  };

  const askDesktop = async () => {
    if (typeof Notification === "undefined") return;
    setDesktop(await Notification.requestPermission());
  };

  const row = (i: Item, compact = false) => (
    <button
      key={i.id}
      onClick={() => openItem(i)}
      className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-ink/[0.04] ${compact ? "" : !i.read ? "bg-marigold-soft/40" : ""}`}
    >
      <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg ${TONE[i.type] ?? "bg-ink/[0.06] text-ink/70"}`}>
        <Icon name={ICON[i.type] ?? "bell"} size={15} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-[13.5px] font-medium">{i.title}</span>
          {!i.read && !compact && <span className="h-2 w-2 shrink-0 rounded-full bg-maroon" aria-label="Unread" />}
        </span>
        <span className="line-clamp-2 block text-[12.5px] text-muted">{i.body}</span>
        <span className="mt-0.5 block text-[11px] text-muted/80">{ago(i.createdAt)}</span>
      </span>
    </button>
  );

  return (
    <>
      <div className="relative" ref={panel}>
        <button
          onClick={() => setOpen((o) => !o)}
          className="adm-icon-btn relative"
          aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
          aria-expanded={open}
        >
          <Icon name="bell" size={19} className={unread ? "adm-ring" : ""} />
          {unread > 0 && (
            <span className="absolute right-1 top-1 grid h-[17px] min-w-[17px] place-items-center rounded-full bg-maroon px-1 text-[10px] font-semibold leading-none text-ivory ring-2 ring-[#f5efe4]">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </button>

        {open && (
          <div className="adm-pop absolute right-0 top-12 z-50 w-[min(380px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_30px_80px_-20px_rgb(23_18_15/0.45)]">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="text-[14px] font-semibold">Notifications</p>
              {unread > 0 && (
                <button onClick={() => markRead()} className="flex items-center gap-1 text-[12.5px] text-maroon hover:underline">
                  <Icon name="check" size={14} /> Mark all read
                </button>
              )}
            </div>
            <div className="max-h-[60vh] space-y-0.5 overflow-y-auto p-2" data-lenis-prevent>
              {items.length === 0 ? (
                <p className="px-3 py-10 text-center text-sm text-muted">No notifications yet. New orders and chats will show up here.</p>
              ) : (
                items.map((i) => row(i))
              )}
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-2.5 text-[12.5px]">
              <button onClick={toggleSound} className="adm-ghost !justify-start" aria-pressed={sound}>
                <Icon name={sound ? "sound" : "mute"} size={15} /> {sound ? "Sound on" : "Sound off"}
              </button>
              {desktop === "default" && (
                <button onClick={askDesktop} className="adm-ghost">Allow desktop alerts</button>
              )}
              {desktop === "granted" && <span className="text-muted">Desktop alerts on</span>}
              <Link href="/admin/messages" onClick={() => setOpen(false)} className="adm-ghost">Email &amp; SMS log</Link>
            </div>
          </div>
        )}
      </div>

      {/* Toasts. Rendered into <body>: the bell sits in the blurred top bar, and a backdrop-filter makes
          "position: fixed" children stick to that bar instead of the window (they ended up half off-screen at the top). */}
      {mounted && createPortal(
      <div className="pointer-events-none fixed bottom-5 right-5 z-[70] flex w-[min(360px,calc(100vw-2.5rem))] flex-col gap-2" aria-live="polite">
        {toasts.map((i) => (
          <div key={i.id} className="adm-toast pointer-events-auto flex items-start gap-1 rounded-2xl border border-line bg-paper p-1.5 shadow-[0_20px_50px_-15px_rgb(23_18_15/0.45)]">
            <div className="min-w-0 flex-1">{row(i, true)}</div>
            <button onClick={() => setToasts((t) => t.filter((x) => x.id !== i.id))} className="adm-icon-btn !h-8 !w-8" aria-label="Dismiss">
              <Icon name="close" size={14} />
            </button>
          </div>
        ))}
      </div>,
      document.body,
      )}
    </>
  );
}
