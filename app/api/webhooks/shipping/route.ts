import { createHmac, timingSafeEqual } from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { SHIPMENT_STATUSES } from "@/lib/format";
import { recordShipmentEvent } from "@/lib/shipping";

/**
 * Live tracking feed from a courier aggregator (Shiprocket, Delhivery, ...).
 * Point the courier's webhook at /api/webhooks/shipping and sign the raw body with
 * SHIPPING_WEBHOOK_SECRET: header `x-signature: <hex HMAC-SHA256 of body>`.
 * Body: { "trackingNumber": "...", "status": "IN_TRANSIT", "location": "Surat Hub", "note": "...", "time": "ISO date" }
 * Map your courier's own status names to these in the courier dashboard or an adapter.
 */
const body = z.object({
  trackingNumber: z.string().trim().min(4).max(40),
  status: z.enum(SHIPMENT_STATUSES),
  location: z.string().trim().max(80).optional(),
  note: z.string().trim().max(200).optional(),
  time: z.string().datetime({ offset: true }).optional(),
});

export async function POST(req: Request) {
  const secret = process.env.SHIPPING_WEBHOOK_SECRET;
  if (!secret || secret.length < 24) return new Response("Webhook not configured", { status: 503 });

  const raw = await req.text();
  if (raw.length > 10_000) return new Response("Too large", { status: 413 });
  const sig = Buffer.from(req.headers.get("x-signature") ?? "", "hex");
  const expected = createHmac("sha256", secret).update(raw).digest();
  if (sig.length !== expected.length || !timingSafeEqual(sig, expected)) {
    await audit("webhook.shipping.bad-signature", {});
    return new Response("Bad signature", { status: 401 });
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }
  const parsed = body.safeParse(json);
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const d = parsed.data;

  const order = await prisma.order.findFirst({ where: { trackingNumber: d.trackingNumber, status: { not: "CANCELLED" } } });
  if (!order) return Response.json({ error: "Unknown tracking number" }, { status: 404 });

  const occurredAt = d.time ? new Date(d.time) : new Date();
  // Couriers retry deliveries of the same event: ignore exact duplicates.
  const dup = await prisma.shipmentEvent.findFirst({ where: { orderId: order.id, status: d.status, occurredAt } });
  if (!dup) await recordShipmentEvent(order.id, { status: d.status, location: d.location, note: d.note, occurredAt, source: "WEBHOOK" });
  return Response.json({ ok: true, duplicate: !!dup });
}
