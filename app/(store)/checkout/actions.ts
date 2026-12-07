"use server";

import { randomBytes } from "crypto";
import { after } from "next/server";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getClientIp, requireUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { cartItemsSchema, checkoutSchema, couponCodeSchema } from "@/lib/validators";
import { shippingFee, zoneFor } from "@/lib/shipping-rates";
import { methodsFor, methodsWhere } from "@/lib/payments";
import { publicPayConfig, startPaymentFor, upiPayment, type PayStart } from "@/lib/payment-gateways";
import { activeZones } from "@/lib/shipping-zones";
import { bestOffer, offerLabel } from "@/lib/offers";
import { liveOffers } from "@/lib/offers-db";
import { OutOfStock, takeStock } from "@/lib/bundles";
import { CouponError, claimCoupon, evaluateCoupon } from "@/lib/coupons";
import { formatINR } from "@/lib/format";
import { getPrefs, getT } from "@/lib/prefs";
import { issueCheckoutOtp, otpRequired, phoneIsVerified, verifyCheckoutOtp } from "@/lib/otp";
import { notifyOrder } from "@/lib/notify";
import type { T } from "@/lib/i18n";

export type CheckoutState =
  | {
      error?: string;
      orderNumber?: string;
      orderId?: string;
      total?: number;
      /** Online payment: open Razorpay's window with this. */
      pay?: PayStart;
      /** Online payment couldn't be started (the order is saved; it can be paid from the order page). */
      payError?: string;
      /** UPI: the shop's details to pay to, with an app link and QR code. */
      upi?: Awaited<ReturnType<typeof upiPayment>>;
    }
  | undefined;
export type CouponPreview = { ok: true; code: string; discount: number; label: string } | { ok: false; error: string };

const itemsSchema = cartItemsSchema;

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
  country: "checkout.errCountry",
};
// Abroad the phone and postal-code rules differ, so do their messages.
const FIELD_ERRORS_ABROAD: Record<string, string> = { phone: "checkout.errPhoneIntl", pincode: "checkout.errPostcode", state: "checkout.errRegion" };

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
    country: fd.get("country") || "IN",
    phone: fd.get("phone"),
    address: fd.get("address"),
    city: fd.get("city"),
    state: fd.get("state") ?? "",
    pincode: fd.get("pincode"),
    notes: fd.get("notes") || undefined,
    paymentMethod: fd.get("paymentMethod"),
    coupon: fd.get("coupon") || undefined,
    items,
  });
  if (!parsed.success) {
    const field = String(parsed.error.issues[0].path[0] ?? "");
    if (field === "items") return { error: t(Array.isArray(items) && items.length === 0 ? "checkout.errBagEmpty" : "checkout.errCartRead") };
    const abroad = String(fd.get("country") || "IN").toUpperCase() !== "IN";
    return { error: t((abroad && FIELD_ERRORS_ABROAD[field]) || FIELD_ERRORS[field] || "checkout.errInvalid") };
  }
  const data = parsed.data;
  const india = data.country === "IN";

  // The destination must be in a zone that is switched on, and the payment method allowed there.
  // (Checked again inside the transaction with the zone used for the charge.)
  const zone = zoneFor(await activeZones(), data.country);
  if (!zone) return { error: t("checkout.errCountry") };
  // Payment methods switched on in Admin → Payments (the amount limits are checked once the total is known).
  const payCfg = await publicPayConfig();
  if (!methodsWhere(payCfg, zone, data.country).includes(data.paymentMethod)) return { error: t("checkout.errPayment") };

  // Cash-on-delivery (or every order, per CHECKOUT_OTP) needs a mobile number confirmed by a one-time code.
  // The code goes by Indian SMS, so it applies to Indian numbers only.
  const phoneVerified = india && (await phoneIsVerified(user.id, data.phone, String(fd.get("otpToken") || "") || undefined));
  if (india && otpRequired(data.paymentMethod) && !phoneVerified) return { error: t("otp.err.required") };
  const { lang } = await getPrefs();

  // Merge duplicate lines
  const qty = new Map<string, number>();
  for (const i of data.items) qty.set(i.productId, Math.min(10, (qty.get(i.productId) ?? 0) + i.quantity));

  try {
    const order = await prisma.$transaction(async (tx) => {
      // Prices always come from the database, never from the browser.
      // A grouped product is only a page; its products go in the bag, never the group itself.
      const products = await tx.product.findMany({ where: { id: { in: [...qty.keys()] }, active: true, type: { not: "GROUPED" } } });
      if (products.length !== qty.size) throw new StockError(t("checkout.errUnavailable"));

      let subtotal = 0;
      for (const p of products) {
        const q = qty.get(p.id)!;
        // Conditional decrement (a bundle takes each of its parts): fails if someone else bought the last piece first.
        try {
          await takeStock(tx, p, q);
        } catch (e) {
          if (e instanceof OutOfStock) throw new StockError(t("checkout.errStock", { n: e.product.stock, name: e.product.name }));
          throw e;
        }
        subtotal += p.price * q;
      }
      // Automatic offer (BOGO, quantity, spend & save): the one that saves most, worked out on DB prices.
      const best = bestOffer(await liveOffers(tx), products.map((p) => ({ productId: p.id, categoryId: p.categoryId, price: p.price, quantity: qty.get(p.id)! })));
      const offerDiscount = best?.discount ?? 0;
      const shownOffer = fd.get("offerQuote");
      if (shownOffer !== null && Number(shownOffer) !== offerDiscount) throw new StockError(t("checkout.errOfferChanged"));
      // Coupon is re-checked here against DB prices; the browser's preview is never trusted.
      let discount = 0;
      let couponId: string | null = null;
      if (data.coupon) {
        const lines = products.map((p) => ({ categoryId: p.categoryId, price: p.price, quantity: qty.get(p.id)! }));
        const res = await evaluateCoupon(tx, data.coupon, user.id, lines);
        await claimCoupon(tx, res.coupon);
        // Together the offer and the coupon can't take more than the bag is worth.
        discount = Math.min(res.discount, subtotal - offerDiscount);
        couponId = res.coupon.id;
      }
      // Delivery charge from the zone as it is now (re-read here, so a change made meanwhile isn't missed).
      const liveZone = zoneFor(await activeZones(tx), data.country);
      if (!liveZone || liveZone.id !== zone.id) throw new StockError(t("checkout.errShipChanged"));
      const pieces = [...qty.values()].reduce((a, b) => a + b, 0);
      const shipping = shippingFee(liveZone, subtotal, pieces);
      // The customer agreed to the charge shown on the page; if it has changed since, show them the new one first.
      const shown = fd.get("shipQuote");
      if (shown !== null && Number(shown) !== shipping) throw new StockError(t("checkout.errShipChanged"));
      const total = subtotal - discount - offerDiscount + shipping;
      if (!methodsFor(payCfg, liveZone, data.country, total).includes(data.paymentMethod)) throw new StockError(t("checkout.errPayLimit"));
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
          country: data.country,
          shippingZone: liveZone.name,
          notes: data.notes,
          paymentMethod: data.paymentMethod,
          lang,
          phoneVerified,
          subtotal,
          shipping,
          discount,
          couponId,
          couponCode: couponId ? data.coupon : null,
          offerDiscount,
          offerId: best?.offer.id ?? null,
          offerName: best ? offerLabel(best.offer, t, formatINR) : null,
          total,
          items: {
            create: products.map((p) => ({ productId: p.id, name: p.name, sku: p.sku, price: p.price, quantity: qty.get(p.id)! })),
          },
        },
      });
    });
    await audit("order.placed", { userId: user.id, detail: [order.orderNumber, order.couponCode && `coupon=${order.couponCode}`, order.offerId && `offer=${order.offerName}`].filter(Boolean).join(" ") });
    // Remember the number on the account for next time.
    if (!user.phone && india) await prisma.user.update({ where: { id: user.id }, data: { phone: data.phone } }).catch(() => null);
    // Emails, SMS and the admin bell go out after the response, so the shopper isn't kept waiting.
    after(() => notifyOrder(order.id, "placed"));
    const placed = { orderNumber: order.orderNumber, orderId: order.id, total: order.total };
    if (order.paymentMethod === "UPI" && payCfg.upi) return { ...placed, upi: await upiPayment(payCfg.upi, order.total, order.orderNumber) };
    if (order.paymentMethod === "RAZORPAY") {
      // The order is saved either way; if the gateway can't be reached the customer pays from the order page.
      const start = await startPaymentFor(order.id, user.id);
      return "error" in start ? { ...placed, payError: t("checkout.errGateway") } : { ...placed, pay: start };
    }
    return placed;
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

/* ── Automatic offers: preview for the bag and checkout ── */

export type OfferQuote = { discount: number; label: string | null };

/** The offer the bag qualifies for right now (prices from the DB). Signed-in or not. */
export async function quoteOffers(items: unknown): Promise<OfferQuote> {
  if (!rateLimit(`offers:${await getClientIp()}`, 120, 60_000).ok) return { discount: 0, label: null };
  const it = itemsSchema.safeParse(items);
  if (!it.success) return { discount: 0, label: null };
  const products = await prisma.product.findMany({ where: { id: { in: it.data.map((i) => i.productId) }, active: true, type: { not: "GROUPED" } } });
  const lines = it.data.flatMap((i) => {
    const p = products.find((x) => x.id === i.productId);
    return p ? [{ productId: p.id, categoryId: p.categoryId, price: p.price, quantity: i.quantity }] : [];
  });
  const best = bestOffer(await liveOffers(), lines);
  if (!best) return { discount: 0, label: null };
  return { discount: best.discount, label: offerLabel(best.offer, await getT(), formatINR) };
}
