"use server";

import { randomBytes } from "crypto";
import { after } from "next/server";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getClientIp, requireUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { checkoutSchema, couponCodeSchema } from "@/lib/validators";
import { CouponError, claimCoupon, evaluateCoupon } from "@/lib/coupons";
import { formatINR } from "@/lib/format";
import { getPrefs, getT } from "@/lib/prefs";
import { issueCheckoutOtp, otpRequired, phoneIsVerified, verifyCheckoutOtp } from "@/lib/otp";
import { notifyOrder } from "@/lib/notify";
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

  // Cash-on-delivery (or every order, per CHECKOUT_OTP) needs a mobile number confirmed by a one-time code.
  const phoneVerified = await phoneIsVerified(user.id, data.phone, String(fd.get("otpToken") || "") || undefined);
  if (otpRequired(data.paymentMethod) && !phoneVerified) return { error: t("otp.err.required") };
  const { lang } = await getPrefs();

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
          lang,
          phoneVerified,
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
    // Remember the number on the account for next time.
    if (!user.phone) await prisma.user.update({ where: { id: user.id }, data: { phone: data.phone } }).catch(() => null);
    // Emails, SMS and the admin bell go out after the response, so the shopper isn't kept waiting.
    after(() => notifyOrder(order.id, "placed"));
    return { orderNumber: order.orderNumber };
  } catch (e) {
    if (e instanceof StockError) return { error: e.message };
    if (e instanceof CouponError) return { error: couponError(e.message, t) };
    console.error("placeOrder failed", e);
    return { error: t("checkout.errFailed") };
  }
}

/* ── Mobile number check (one-time code) ── */

export type OtpState = { ok?: boolean; resendIn?: number; error?: string; token?: string };

export async function sendCheckoutCode(phone: string): Promise<OtpState> {
  const user = await requireUser("/checkout");
  const t = await getT();
  if (!rateLimit(`otp-ip:${await getClientIp()}`, 10, 15 * 60_000).ok) return { error: t("otp.err.rate") };
  const { lang } = await getPrefs();
  const res = await issueCheckoutOtp(user, String(phone).trim(), lang);
  if ("ok" in res) return { ok: true, resendIn: res.resendIn };
  if (res.error === "cooldown") return { ok: true, resendIn: res.resendIn };
  return { error: t(`otp.err.${res.error}`) };
}

export async function verifyCheckoutCode(phone: string, code: string): Promise<OtpState> {
  const user = await requireUser("/checkout");
  const t = await getT();
  const res = await verifyCheckoutOtp(user.id, String(phone).trim(), String(code).trim());
  if ("ok" in res) return { ok: true, token: res.token };
  if (res.error === "wrong") return { error: t("otp.err.wrong", { left: res.left }) };
  return { error: t(`otp.err.${res.error}`) };
}
