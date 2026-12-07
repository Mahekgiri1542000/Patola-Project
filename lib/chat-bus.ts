import "server-only";
import type { EventEmitter } from "node:events";
import type { WireMessage } from "./chat";

/*
  Live-chat events, pushed to open WebSockets by server.mjs (same process, shared through globalThis).
  When the app runs without that server (plain `next start`), there is no bus and this does nothing:
  the chat window falls back to polling.
*/
export type ChatEvent =
  | { type: "messages"; threadId: string; messages: WireMessage[]; agent: boolean }
  | { type: "thread"; threadId: string; audience: "admin" } // status, unread count or list order changed
  | { type: "typing"; threadId: string; from: "VISITOR" | "AGENT"; audience?: "admin" }
  | { type: "edited"; threadId: string; message: WireMessage } // staff changed a reply
  | { type: "deleted"; threadId: string; ids: string[] } // staff removed messages
  | { type: "threadDeleted"; threadId: string }; // staff removed the whole conversation

const bus = () => (globalThis as { __gpChatBus?: EventEmitter }).__gpChatBus;

export function publish(evt: ChatEvent) {
  try {
    bus()?.emit("event", evt);
  } catch (e) {
    console.error("chat publish failed", e);
  }
}

export const liveChatAvailable = () => !!bus();
