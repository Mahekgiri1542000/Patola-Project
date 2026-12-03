"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { getClientIp } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { getT } from "@/lib/prefs";

export type TrackResult =
  | {
      ok: true;
      orderNumber: string;
      status: string;
      placedAt: string;
      city: string;
      itemCount: number;
      courier: string | null;
      trackingNumber: string | null;
      trackingUrl: string | null;
      events: { id: string; status: string; location: string | null; note: string | null; occurredAt: string }[];
    }
  | { ok: false; error: string };

const input = z.object({
  orderNumber: z.string().trim().toUpperCase().regex(/^GP[0-9A-Z]{4,8}-[0-9A-Z]{4,12}$/, "Enter the order number from your confirmation, e.g. GP261203-A1B2C3"),
  contact: z.string().trim().toLowerCase().min(5).max(120),
});

/** Public lookup: needs the order number AND the email or mobile used on it. */
export async function lookupOrder(orderNumber: string, contact: string): Promise<TrackResult> {
  const t = await getT();
  if (!rateLimit(`track:${await getClientIp()}`, 30, 15 * 60_000).ok) return { ok: false, error: t("track.err.rate") };
  const parsed = input.safeParse({ orderNumber, contact });
  if (!parsed.success) return { ok: false, error: t(parsed.error.issues[0].path[0] === "contact" ? "track.err.contact" : "track.err.number") };

  const order = await prisma.order.findUnique({
    where: { orderNumber: parsed.data.orderNumber },
    include: { shipmentEvents: { orderBy: { occurredAt: "desc" } }, _count: { select: { items: true } } },
  });
  const c = parsed.data.contact.replace(/^\+?91[\s-]?/, "").replace(/\s/g, "");
  // Same message whether the order or the contact is wrong, so order numbers can't be probed.
  if (!order || (order.email.toLowerCase() !== parsed.data.contact && order.phone !== c)) {
    return { ok: false, error: t("track.err.notFound") };
  }
  return {
    ok: true,
    orderNumber: order.orderNumber,
    status: order.status,
    placedAt: order.createdAt.toISOString(),
    city: order.city,
    itemCount: order._count.items,
    courier: order.courier,
    trackingNumber: order.trackingNumber,
    trackingUrl: order.trackingUrl,
    events: order.shipmentEvents.map((e) => ({ id: e.id, status: e.status, location: e.location, note: e.note, occurredAt: e.occurredAt.toISOString() })),
  };
}
