import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { can, type Permission } from "@/lib/permissions";

export const dynamic = "force-dynamic";

// Each staff member only hears about the sections their role covers.
const KINDS: [prefix: string, perm: Permission][] = [["ORDER_", "orders"], ["STOCK_", "products"], ["RETURN_", "returns"], ["CHAT_", "chat"]];

async function admin() {
  const u = await getCurrentUser();
  return u && u.role === "ADMIN" && u.mfa ? u : null;
}

function visible(perms: string[]) {
  const prefixes = KINDS.filter(([, p]) => can(perms, p)).map(([prefix]) => prefix);
  return prefixes.length ? { OR: prefixes.map((p) => ({ type: { startsWith: p } })) } : { id: "-" }; // "-" matches nothing
}

// GET → the latest notifications, the unread count, and the sidebar badge counts (polled by the admin bell)
export async function GET() {
  const u = await admin();
  if (!u) return new NextResponse("Forbidden", { status: 403 });
  const mine = visible(u.permissions);
  const [items, unread, orders, returns, chats] = await Promise.all([
    prisma.notification.findMany({ where: mine, orderBy: { createdAt: "desc" }, take: 25 }),
    prisma.notification.count({ where: { readAt: null, ...mine } }),
    can(u.permissions, "orders") ? prisma.order.count({ where: { status: "PENDING" } }) : 0,
    can(u.permissions, "returns") ? prisma.returnRequest.count({ where: { status: { in: ["REQUESTED", "APPROVED", "RECEIVED"] } } }) : 0,
    can(u.permissions, "chat") ? prisma.chatThread.count({ where: { status: { not: "CLOSED" }, unreadAdmin: { gt: 0 } } }) : 0,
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
  const u = await admin();
  if (!u) return new NextResponse("Forbidden", { status: 403 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  await prisma.notification.updateMany({ where: { readAt: null, ...visible(u.permissions), ...(parsed.data.id && { id: parsed.data.id }) }, data: { readAt: new Date() } });
  return NextResponse.json({ ok: true });
}
