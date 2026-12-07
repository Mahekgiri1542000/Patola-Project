"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/*
  Live chat over WebSocket (server.mjs, /ws/chat). Fetches a short-lived ticket, connects,
  reconnects with backoff, and reports `connected` so callers can poll as a fallback while it's down.
  `restart()` tries again at once, e.g. after the visitor's first message creates the conversation.
*/
export function useChatSocket<E>({ ticketUrl, enabled, onEvent }: { ticketUrl: string; enabled: boolean; onEvent: (e: E) => void }) {
  const [connected, setConnected] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const ws = useRef<WebSocket | null>(null);
  const handler = useRef(onEvent);
  handler.current = onEvent;

  useEffect(() => {
    if (!enabled || typeof WebSocket === "undefined") return;
    let stopped = false;
    let retry = 0;
    let timer = 0;

    const later = () => {
      if (stopped) return;
      const wait = Math.min(15_000, 1000 * 2 ** retry++);
      timer = window.setTimeout(connect, wait);
    };

    async function connect() {
      if (stopped) return;
      const res = await fetch(ticketUrl, { cache: "no-store" }).catch(() => null);
      if (stopped) return;
      if (!res?.ok) return later();
      const { ticket } = (await res.json().catch(() => ({}))) as { ticket?: string | null };
      // No ticket: no conversation yet, or the server runs without live chat. Callers poll; restart() retries.
      if (!ticket) return;
      const sock = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws/chat?ticket=${encodeURIComponent(ticket)}`);
      ws.current = sock;
      sock.onopen = () => {
        retry = 0;
        setConnected(true);
      };
      sock.onmessage = (m) => {
        try {
          handler.current(JSON.parse(m.data) as E);
        } catch {}
      };
      sock.onclose = (e) => {
        if (ws.current === sock) ws.current = null;
        setConnected(false);
        if (stopped) return;
        if (e.code === 4001) connect(); // ticket ran out: fetch a fresh one now
        else later();
      };
    }

    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      ws.current?.close();
      ws.current = null;
      setConnected(false);
    };
  }, [enabled, ticketUrl, attempt]);

  const send = useCallback((data: object) => {
    if (ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify(data));
  }, []);
  const restart = useCallback(() => {
    if (!ws.current) setAttempt((a) => a + 1);
  }, []);

  return { connected, send, restart };
}
