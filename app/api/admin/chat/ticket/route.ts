import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { liveChatAvailable } from "@/lib/chat-bus";
import { signToken } from "@/lib/session";

export const dynamic = "force-dynamic";

// GET /api/admin/chat/ticket → a ticket to open /ws/chat for every conversation (staff with 2FA only).
// Kept short so a signed-out admin's socket closes soon after.
export async function GET() {
  const u = await getCurrentUser();
  if (!u || u.role !== "ADMIN" || !u.mfa) return new NextResponse("Forbidden", { status: 403 });
  const ticket = liveChatAvailable() ? await signToken({ purpose: "chat-ws", scope: "admin", sub: u.id }, "10m") : null;
  return NextResponse.json({ ticket }, { headers: { "Cache-Control": "no-store" } });
}
