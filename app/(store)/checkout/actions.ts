"use server";

import { randomBytes } from "crypto";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getClientIp, requireUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { checkoutSchema, couponCodeSchema } from "@/lib/validators";
import { CouponError, claimCoupon, evaluateCoupon } from "@/lib/coupons";
import { formatINR } from "@/lib/format";
import { getT } from "@/lib/prefs";
import type { T } from "@/lib/i18n";

export type CheckoutState = { error?: string; orderNumber?: string } | undefined;
export type CouponPreview = { ok: true; code: string; discount: number; label: string } | { ok: false; error: string };

const itemsSchema = checkoutSchema.shape.items;

/** Same wording as describeCoupon, in the visitor's language. */
function couponLabel(c: { type: string; value: number; minSubtotal: number; maxDiscount: number | null }, t: T) {
  const parts = [c.type === "PERCENT" ? t("checkout.cpnPct", { n: c.value }) : t("checkout.cpnAmt", { amt: formatINR(c.value) })];
  if (c.minSubtotal > 0) parts.push(t("checkout.cpnAbove", { amt: formatINR(c.minSubtotal) }));
  if (c.type === "PERCENT" && c.maxDiscount) parts.push(t("checkout.cpnUpTo", { amt: formatINR(c.maxDiscount) }));
  return parts.join(" ");
}

// lib/coupons.ts throws English messages; translate the known ones.
const COUPON_ERRORS: Record<string, string> = {
  "This coupon code is not valid.": "checkout.errCouponInvalid",
  "This coupon is not active yet.": "checkout.errCouponNotYet",
  "This coupon has expired.": "checkout.errCouponExpired",
  "This coupon has been fully used.": "checkout.errCouponUsedUp",
  "You have already used this coupon.": "checkout.errCouponMine",
  "This coupon doesn't apply to the items in your bag.": "checkout.errCouponItems",
  "This coupon was just used up. Please try again.": "checkout.errCouponJustUsed",
};
function couponError(msg: string, t: T) {
  if (COUPON_ERRORS[msg]) return t(COUPON_ERRORS[msg]);
  const m = /^Add (.+) more to use this coupon \(minimum (.+)\)\.$/.exec(msg);
  return m ? t("checkout.errCouponMin", { amt: m[1], min: m[2] }) : msg;
}

// Validation messages for the checkout form, by field.
const FIELD_ERRORS: Record<string, string> = {
  name: "checkout.errName",
  email: "checkout.errEmail",
  phone: "checkout.errPhone",
  address: "checkout.errAddress",
  city: "checkout.errCity",
  state: "checkout.errState",
  pincode: "checkout.errPincode",
  notes: "checkout.errNotes",
  paymentMethod: "checkout.errPayment",
  coupon: "checkout.errCouponCode",
};

/** Checks a coupon against the current bag. Prices are read from the DB. */
export async function previewCoupon(code: string, items: unknown): Promise<CouponPreview> {
  const user = await requireUser("/checkout");
  const t = await getT();
  if (!rateLimit(`coupon:${user.id}`, 20, 10 * 60_000).ok) return { ok: false, error: t("checkout.errCouponRate") };
  const c = couponCodeSchema.safeParse(code);
  if (!c.success) return { ok: false, error: t("checkout.errCouponCode") };
  const it = itemsSchema.safeParse(items);
  if (!it.success) return { ok: false, error: t("checkout.errBagEmpty") };

  const products = await prisma.product.findMany({ where: { id: { in: it.data.map((i) => i.productId) }, active: true } });
  const lines = it.data.flatMap((i) => {
    const p = products.find((x) => x.id === i.productId);
    return p ? [{ categoryId: p.categoryId, price: p.price, quantity: i.quantity }] : [];
  });
  try {
    const { coupon, discount } = await evaluateCoupon(prisma, c.data, user.id, lines);
    return { ok: true, code: coupon.code, discount, label: coupon.description || couponLabel(coupon, t) };
  } catch (e) {
    if (e instanceof CouponError) return { ok: false, error: couponError(e.message, t) };
    throw e;
  }
}

const SHIPPING_FREE_ABOVE = 0; // free shipping everywhere in India
const SHIPPING_FEE = 0;

class StockError extends Error {}

export async function placeOrder(_: CheckoutState, fd: FormData): Promise<CheckoutState> {
  const user = await requireUser("/checkout");
  const t = await getT();
  if (!rateLimit(`order:${user.id}`, 5, 10 * 60_000).ok || !rateLimit(`order-ip:${await getClientIp()}`, 10, 10 * 60_000).ok) {
    return { error: t("checkout.errOrderRate") };
  }

  let items: unknown;
  try {
    items = JSON.parse(String(fd.get("items") || "[]"));
  } catch {
    return { error: t("checkout.errCartRead") };
  }
  const parsed = checkoutSchema.safeParse({
    name: fd.get("name"),
    email: fd.get("email"),
    phone: fd.get("phone"),
    address: fd.get("address"),
    city: fd.get("city"),
    state: fd.get("state"),
    pincode: fd.get("pincode"),
    notes: fd.get("notes") || undefined,
    paymentMethod: fd.get("paymentMethod"),
    coupon: fd.get("coupon") || undefined,
    items,
  });
  if (!parsed.success) {
    const field = String(parsed.error.issues[0].path[0] ?? "");
    if (field === "items") return { error: t(Array.isArray(items) && items.length === 0 ? "checkout.errBagEmpty" : "checkout.errCartRead") };
    return { error: t(FIELD_ERRORS[field] ?? "checkout.errInvalid") };
  }
  const data = parsed.data;

  // Merge duplicate lines
  const qty = new Map<string, number>();
  for (const i of data.items) qty.set(i.productId, Math.min(10, (qty.get(i.productId) ?? 0) + i.quantity));

  try {
    const order = await prisma.$transaction(async (tx) => {
      // Prices always come from the database, never from the browser.
      const products = await tx.product.findMany({ where: { id: { in: [...qty.keys()] }, active: true } });
      if (products.length !== qty.size) throw new StockError(t("checkout.errUnavailable"));

      let subtotal = 0;
      for (const p of products) {
        const q = qty.get(p.id)!;
        // Conditional decrement: fails if someone else bought the last piece first.
        const res = await tx.product.updateMany({ where: { id: p.id, stock: { gte: q } }, data: { stock: { decrement: q } } });
        if (res.count === 0) throw new StockError(t("checkout.errStock", { n: p.stock, name: p.name }));
        subtotal += p.price * q;
      }
      // Coupon is re-checked here against DB prices; the browser's preview is never trusted.
      let discount = 0;
      let couponId: string | null = null;
      if (data.coupon) {
        const lines = products.map((p) => ({ categoryId: p.categoryId, price: p.price, quantity: qty.get(p.id)! }));
        const res = await evaluateCoupon(tx, data.coupon, user.id, lines);
        await claimCoupon(tx, res.coupon);
        discount = res.discount;
        couponId = res.coupon.id;
      }
      const shipping = subtotal >= SHIPPING_FREE_ABOVE ? 0 : SHIPPING_FEE;
      const d = new Date();
      const orderNumber = `GP${d.getFullYear() % 100}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}-${randomBytes(3).toString("hex").toUpperCase()}`;

      return tx.order.create({
        data: {
          orderNumber,
          userId: user.id,
          email: data.email,
          name: data.name,
          phone: data.phone,
          address: data.address,
          city: data.city,
          state: data.state,
          pincode: data.pincode,
          notes: data.notes,
          paymentMethod: data.paymentMethod,
          subtotal,
          shipping,
          discount,
          couponId,
          couponCode: couponId ? data.coupon : null,
          total: subtotal - discount + shipping,
          items: {
            create: products.map((p) => ({ productId: p.id, name: p.name, sku: p.sku, price: p.price, quantity: qty.get(p.id)! })),
          },
        },
      });
    });
    await audit("order.placed", { userId: user.id, detail: order.couponCode ? `${order.orderNumber} coupon=${order.couponCode}` : order.orderNumber });
    return { orderNumber: order.orderNumber };
  } catch (e) {
    if (e instanceof StockError) return { error: e.message };
    if (e instanceof CouponError) return { error: couponError(e.message, t) };
    console.error("placeOrder failed", e);
    return { error: t("checkout.errFailed") };
  }
}
