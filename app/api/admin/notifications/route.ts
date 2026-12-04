import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

async function admin() {
  const u = await getCurrentUser();
  return u && u.role === "ADMIN" && u.mfa ? u : null;
}

// GET → the latest notifications, the unread count, and the sidebar badge counts (polled by the admin bell)
export async function GET() {
  if (!(await admin())) return new NextResponse("Forbidden", { status: 403 });
  const [items, unread, orders, returns, chats] = await Promise.all([
    prisma.notification.findMany({ orderBy: { createdAt: "desc" }, take: 25 }),
    prisma.notification.count({ where: { readAt: null } }),
    prisma.order.count({ where: { status: "PENDING" } }),
    prisma.returnRequest.count({ where: { status: { in: ["REQUESTED", "APPROVED", "RECEIVED"] } } }),
    prisma.chatThread.count({ where: { status: { not: "CLOSED" }, unreadAdmin: { gt: 0 } } }),
  ]);
  return NextResponse.json(
    {
      items: items.map((n) => ({ id: n.id, type: n.type, title: n.title, body: n.body, href: n.href, createdAt: n.createdAt.toISOString(), read: !!n.readAt })),
      unread,
      counts: { orders, returns, chats },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

const Body = z.object({ action: z.literal("read"), id: z.string().cuid().optional() });

// POST { action: "read", id? } → mark one notification (or all) as read
export async function POST(req: Request) {
  if (!(await admin())) return new NextResponse("Forbidden", { status: 403 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  await prisma.notification.updateMany({ where: { readAt: null, ...(parsed.data.id && { id: parsed.data.id }) }, data: { readAt: new Date() } });
  return NextResponse.json({ ok: true });
}
