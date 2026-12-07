import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { findUserThread } from "@/lib/chat";
import { liveChatAvailable } from "@/lib/chat-bus";
import { signToken } from "@/lib/session";

export const dynamic = "force-dynamic";

// GET /api/chat/ticket → a short-lived ticket to open /ws/chat for the signed-in customer's own conversation.
export async function GET() {
  const user = liveChatAvailable() ? await getCurrentUser() : null;
  const thread = user ? await findUserThread(user.id) : null;
  if (!thread) return NextResponse.json({ ticket: null }, { headers: { "Cache-Control": "no-store" } });
  const ticket = await signToken({ purpose: "chat-ws", scope: "visitor", thread: thread.id }, "30m");
  return NextResponse.json({ ticket }, { headers: { "Cache-Control": "no-store" } });
}
