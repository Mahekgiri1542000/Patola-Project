"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getClientIp, requireUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { markOrderPaid, razorpayKeys, startPaymentFor, validPaymentSignature, type PayStart } from "@/lib/payment-gateways";
import { getT } from "@/lib/prefs";

/** "Pay now" on the order page (or trying again after closing the payment window). */
export async function payOrder(orderId: string): Promise<PayStart | { error: string }> {
  const user = await requireUser();
  const t = await getT();
  if (!rateLimit(`pay:${user.id}`, 20, 10 * 60_000).ok) return { error: t("checkout.errOrderRate") };
  const res = await startPaymentFor(String(orderId), user.id);
  if ("error" in res) return { error: t(res.error === "gateway" ? "checkout.errGateway" : "pay.failed") };
  return res;
}

const proof = z.object({
  razorpay_order_id: z.string().regex(/^order_[A-Za-z0-9]{6,40}$/),
  razorpay_payment_id: z.string().regex(/^pay_[A-Za-z0-9]{6,40}$/),
  razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/),
});

/**
  Razorpay's window reports a successful payment. The signature proves it came from Razorpay for this
  order (only Razorpay and we know the key secret); then the order is marked paid.
*/
export async function confirmPayment(orderId: string, response: unknown): Promise<{ ok: true } | { error: string }> {
  const user = await requireUser();
  const t = await getT();
  if (!rateLimit(`pay-confirm:${await getClientIp()}`, 30, 10 * 60_000).ok) return { error: t("pay.failed") };
  const p = proof.safeParse(response);
  if (!p.success) return { error: t("pay.failed") };
  const { razorpay_order_id: rzpOrderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = p.data;

  const order = await prisma.order.findFirst({ where: { id: String(orderId), userId: user.id }, select: { id: true, orderNumber: true, gatewayOrderId: true, paymentStatus: true } });
  if (!order || order.gatewayOrderId !== rzpOrderId) return { error: t("pay.failed") };
  if (order.paymentStatus === "PAID") return { ok: true }; // the webhook got there first

  const keys = await razorpayKeys();
  if (!keys || !validPaymentSignature(keys.keySecret, rzpOrderId, paymentId, signature)) {
    await audit("payment.bad-signature", { userId: user.id, detail: `${order.orderNumber} ${paymentId}` });
    return { error: t("pay.failed") };
  }
  const { changed } = await markOrderPaid(rzpOrderId, paymentId);
  if (changed) await audit("payment.received", { userId: user.id, detail: `${order.orderNumber} ${paymentId} (checkout)` });
  revalidatePath(`/account/orders/${order.id}`);
  return { ok: true };
}
