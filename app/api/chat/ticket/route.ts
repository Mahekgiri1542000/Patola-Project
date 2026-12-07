import { NextResponse } from "next/server";
import { findThread } from "@/lib/chat";
import { liveChatAvailable } from "@/lib/chat-bus";
import { signToken } from "@/lib/session";

export const dynamic = "force-dynamic";

// GET /api/chat/ticket → a short-lived ticket to open /ws/chat for the visitor's own conversation.
export async function GET() {
  const thread = liveChatAvailable() ? await findThread() : null;
  if (!thread) return NextResponse.json({ ticket: null }, { headers: { "Cache-Control": "no-store" } });
  const ticket = await signToken({ purpose: "chat-ws", scope: "visitor", thread: thread.id }, "30m");
  return NextResponse.json({ ticket }, { headers: { "Cache-Control": "no-store" } });
}
