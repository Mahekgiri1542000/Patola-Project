import "server-only";
import { createHmac } from "crypto";
import QRCode from "qrcode";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "./db";
import { decrypt, safeEqual } from "./crypto";
import { DEFAULT_RULES, PAY_METHODS, upiLink, type PayConfig, type PayMethod } from "./payments";

/*
  Payment settings (Admin → Payments) and the Razorpay API.

  Razorpay flow: when a customer picks "Pay online", the order is saved (stock held, payment UNPAID) and a
  Razorpay order is created for its total. The browser opens Razorpay's payment window; when it reports
  success, the server checks the signature with the key secret and marks the order PAID. A webhook
  (/api/webhooks/razorpay) does the same in case the browser closes before that. Unpaid orders can be paid
  later from the customer's order page.
*/

type Row = Awaited<ReturnType<typeof prisma.paymentMethod.findMany>>[number];
type Db = Pick<PrismaClient, "paymentMethod">;

export async function paymentRows(db: Db = prisma): Promise<Map<PayMethod, Row | undefined>> {
  const rows = await db.paymentMethod.findMany();
  return new Map(PAY_METHODS.map((k) => [k, rows.find((r) => r.key === k)]));
}

/** What the checkout may know. A method nobody has saved yet keeps its default (see DEFAULT_RULES). */
export async function publicPayConfig(db: Db = prisma): Promise<PayConfig> {
  const rows = await paymentRows(db);
  const rules = Object.fromEntries(
    PAY_METHODS.map((k) => {
      const r = rows.get(k);
      if (!r) return [k, DEFAULT_RULES[k]];
      // Razorpay can only be on once its keys are saved.
      const enabled = r.enabled && (k !== "RAZORPAY" || (!!r.keyId && !!r.keySecretEnc));
      return [k, { enabled, minOrder: r.minOrder, maxOrder: r.maxOrder, abroad: r.abroad }];
    }),
  ) as PayConfig["rules"];
  const upi = rows.get("UPI");
  return { rules, upi: upi?.upiId ? { id: upi.upiId, payee: upi.payeeName || "Store" } : null };
}

/* ── Razorpay ─────────────────────────────────────────────── */

export type RazorpayKeys = { keyId: string; keySecret: string; webhookSecret: string | null };

export async function razorpayKeys(): Promise<RazorpayKeys | null> {
  const r = await prisma.paymentMethod.findUnique({ where: { key: "RAZORPAY" } });
  if (!r?.keyId || !r.keySecretEnc) return null;
  try {
    return { keyId: r.keyId, keySecret: decrypt(r.keySecretEnc), webhookSecret: r.webhookSecEnc ? decrypt(r.webhookSecEnc) : null };
  } catch {
    // AUTH_SECRET changed since the keys were saved: they have to be entered again.
    console.error("[payments] can't decrypt the Razorpay keys (AUTH_SECRET changed?). Enter them again in Admin → Payments.");
    return null;
  }
}

export class GatewayError extends Error {
  constructor(message: string, readonly network = false) {
    super(message);
  }
}

async function razorpay<T>(keys: Pick<RazorpayKeys, "keyId" | "keySecret">, path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`https://api.razorpay.com/v1${path}`, {
      method: init?.method ?? "GET",
      headers: {
        Authorization: `Basic ${Buffer.from(`${keys.keyId}:${keys.keySecret}`).toString("base64")}`,
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
      },
      body: init?.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch (e) {
    throw new GatewayError(`Couldn't reach Razorpay (${e instanceof Error ? e.message : "network error"}).`, true);
  }
  const json = (await res.json().catch(() => ({}))) as { error?: { description?: string } };
  if (!res.ok) throw new GatewayError(json.error?.description || `Razorpay answered ${res.status}.`);
  return json as T;
}

/** Checks the keys work by listing one order. Null when they're fine; `network` when Razorpay couldn't be reached at all. */
export async function testRazorpay(keys: Pick<RazorpayKeys, "keyId" | "keySecret">): Promise<{ error: string; network: boolean } | null> {
  try {
    await razorpay(keys, "/orders?count=1");
    return null;
  } catch (e) {
    return e instanceof GatewayError ? { error: e.message, network: e.network } : { error: "Unexpected error.", network: false };
  }
}

type RzpOrder = { id: string; amount: number; currency: string; status: string };

/** The Razorpay order for one of ours: reuses the one already made, or creates it. Amounts in paise. */
export async function razorpayOrderFor(orderId: string): Promise<{ keyId: string; rzpOrderId: string; amount: number }> {
  const keys = await razorpayKeys();
  if (!keys) throw new GatewayError("Online payment isn't set up.");
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
  const amount = order.total * 100;
  if (order.gatewayOrderId) {
    // Still the right amount (an admin can't change totals, but be safe) and not already paid.
    const existing = await razorpay<RzpOrder>(keys, `/orders/${encodeURIComponent(order.gatewayOrderId)}`).catch(() => null);
    if (existing && existing.amount === amount && existing.status !== "paid") return { keyId: keys.keyId, rzpOrderId: existing.id, amount };
  }
  const created = await razorpay<RzpOrder>(keys, "/orders", {
    method: "POST",
    body: { amount, currency: "INR", receipt: order.orderNumber, notes: { orderNumber: order.orderNumber } },
  });
  await prisma.order.update({ where: { id: order.id }, data: { gatewayOrderId: created.id } });
  return { keyId: keys.keyId, rzpOrderId: created.id, amount };
}

/** The signature Razorpay's payment window returns: HMAC-SHA256 of "order_id|payment_id" with the key secret. */
export function validPaymentSignature(keySecret: string, rzpOrderId: string, paymentId: string, signature: string) {
  const expected = createHmac("sha256", keySecret).update(`${rzpOrderId}|${paymentId}`).digest("hex");
  return safeEqual(expected, signature);
}

/** Webhook signature: HMAC-SHA256 of the raw body with the webhook secret. */
export function validWebhookSignature(webhookSecret: string, raw: string, signature: string) {
  const expected = createHmac("sha256", webhookSecret).update(raw).digest("hex");
  return safeEqual(expected, signature);
}

/**
  Marks the order paid. Only an order that is still unpaid and not cancelled changes, so the webhook and
  the browser confirming the same payment don't do it twice. Returns true when this call made the change.
*/
export async function markOrderPaid(rzpOrderId: string, paymentId: string): Promise<{ changed: boolean; orderId: string | null }> {
  const order = await prisma.order.findFirst({ where: { gatewayOrderId: rzpOrderId }, select: { id: true } });
  if (!order) return { changed: false, orderId: null };
  const res = await prisma.order.updateMany({
    where: { id: order.id, paymentStatus: "UNPAID" },
    data: { paymentStatus: "PAID", gatewayPaymentId: paymentId, paidAt: new Date() },
  });
  return { changed: res.count > 0, orderId: order.id };
}

/* ── Starting a payment for a customer ───────────────────── */

/** What the browser needs to open Razorpay's payment window. Nothing secret. */
export type PayStart = {
  orderId: string;
  orderNumber: string;
  keyId: string;
  rzpOrderId: string;
  amount: number; // paise
  store: string;
  prefill: { name: string; email: string; contact: string };
  test: boolean;
};

/** Starts (or restarts) the online payment of one of this customer's own unpaid orders. */
export async function startPaymentFor(orderId: string, userId: string): Promise<PayStart | { error: "not-payable" | "gateway" }> {
  const order = await prisma.order.findFirst({ where: { id: orderId, userId } });
  if (!order || order.paymentMethod !== "RAZORPAY" || order.paymentStatus !== "UNPAID" || order.status === "CANCELLED") return { error: "not-payable" };
  try {
    const r = await razorpayOrderFor(order.id);
    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      keyId: r.keyId,
      rzpOrderId: r.rzpOrderId,
      amount: r.amount,
      store: process.env.STORE_NAME || "GUJ Patolas",
      // Razorpay wants the number without spaces; abroad it keeps the + and country code.
      prefill: { name: order.name, email: order.email, contact: order.phone.replace(/[^\d+]/g, "") },
      test: r.keyId.startsWith("rzp_test_"),
    };
  } catch (e) {
    console.error("[payments] couldn't start a Razorpay payment", order.orderNumber, e instanceof Error ? e.message : e);
    return { error: "gateway" };
  }
}

/** UPI details for an order: the upi:// link and a QR code (data URL) any UPI app can scan. */
export async function upiPayment(upi: { id: string; payee: string }, amount: number, orderNumber: string) {
  const link = upiLink(upi, amount, orderNumber);
  const qr = await QRCode.toDataURL(link, { margin: 1, width: 220, color: { dark: "#1c1512", light: "#ffffff" } }).catch(() => null);
  return { ...upi, link, qr };
}
