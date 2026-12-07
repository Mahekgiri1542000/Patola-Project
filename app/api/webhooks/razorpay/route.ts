import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { markOrderPaid, razorpayKeys, validWebhookSignature } from "@/lib/payment-gateways";

/**
 * Razorpay webhook: marks an order paid even if the customer closed the browser before the payment
 * window could tell us. In the Razorpay dashboard (Settings → Webhooks) add this URL, a secret, and the
 * events "payment.captured" and "order.paid". Paste the same secret in Admin → Payments.
 * Razorpay signs the raw body: header `x-razorpay-signature` = hex HMAC-SHA256(body, webhook secret).
 */
type Payment = { id: string; order_id: string | null; amount: number; currency: string; status: string };
type Event = { event: string; payload?: { payment?: { entity?: Payment } } };

export async function POST(req: Request) {
  const keys = await razorpayKeys();
  if (!keys?.webhookSecret) return new Response("Webhook not configured", { status: 503 });

  const raw = await req.text();
  if (raw.length > 100_000) return new Response("Too large", { status: 413 });
  if (!validWebhookSignature(keys.webhookSecret, raw, req.headers.get("x-razorpay-signature") ?? "")) {
    await audit("webhook.razorpay.bad-signature", {});
    return new Response("Bad signature", { status: 401 });
  }

  let body: Event;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }
  // Other events (refunds, failures...) are acknowledged so Razorpay doesn't keep retrying them.
  if (body.event !== "payment.captured" && body.event !== "order.paid") return Response.json({ ok: true, ignored: body.event });

  const p = body.payload?.payment?.entity;
  if (!p?.order_id || p.status !== "captured") return Response.json({ ok: true, ignored: "not captured" });
  const order = await prisma.order.findFirst({ where: { gatewayOrderId: p.order_id }, select: { orderNumber: true, total: true } });
  // Payments made elsewhere on the same Razorpay account (not from this shop) are none of ours.
  if (!order) return Response.json({ ok: true, ignored: "unknown order" });
  if (p.currency !== "INR" || p.amount !== order.total * 100) {
    await audit("payment.amount-mismatch", { detail: `${order.orderNumber} ${p.id} got ${p.amount} ${p.currency}, expected ${order.total * 100} INR` });
    return Response.json({ ok: true, ignored: "amount mismatch" });
  }
  const { changed } = await markOrderPaid(p.order_id, p.id);
  if (changed) await audit("payment.received", { detail: `${order.orderNumber} ${p.id} (webhook)` });
  return Response.json({ ok: true, changed });
}
