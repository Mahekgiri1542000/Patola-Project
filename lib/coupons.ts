import "server-only";
import type { Coupon, Prisma, PrismaClient } from "@prisma/client";
import { couponDiscount, formatINR } from "./format";

type Db = PrismaClient | Prisma.TransactionClient;
export type CouponLine = { categoryId: string; price: number; quantity: number };

export class CouponError extends Error {}

/**
 * Checks a code against the cart and returns the discount. Throws CouponError with a
 * customer-facing message when the coupon can't be used. Prices must come from the DB.
 */
export async function evaluateCoupon(db: Db, rawCode: string, userId: string, lines: CouponLine[]) {
  const code = rawCode.trim().toUpperCase();
  const coupon = await db.coupon.findUnique({ where: { code } });
  const now = new Date();
  if (!coupon || !coupon.active) throw new CouponError("This coupon code is not valid.");
  if (coupon.startsAt && coupon.startsAt > now) throw new CouponError("This coupon is not active yet.");
  if (coupon.endsAt && coupon.endsAt < now) throw new CouponError("This coupon has expired.");
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) throw new CouponError("This coupon has been fully used.");

  if (coupon.perCustomerLimit !== null) {
    const mine = await db.order.count({ where: { userId, couponId: coupon.id, status: { not: "CANCELLED" } } });
    if (mine >= coupon.perCustomerLimit) throw new CouponError("You have already used this coupon.");
  }

  const subtotal = lines.reduce((s, l) => s + l.price * l.quantity, 0);
  if (subtotal < coupon.minSubtotal) {
    throw new CouponError(`Add ${formatINR(coupon.minSubtotal - subtotal)} more to use this coupon (minimum ${formatINR(coupon.minSubtotal)}).`);
  }
  const eligible = coupon.categoryId
    ? lines.filter((l) => l.categoryId === coupon.categoryId).reduce((s, l) => s + l.price * l.quantity, 0)
    : subtotal;
  if (eligible === 0) throw new CouponError("This coupon doesn't apply to the items in your bag.");

  const discount = couponDiscount(coupon, eligible);
  return { coupon, discount };
}

/**
 * Claims one use of the coupon inside the order transaction. Compare-and-set on usedCount,
 * so two orders can't both take the last use.
 */
export async function claimCoupon(tx: Prisma.TransactionClient, coupon: Coupon) {
  const res = await tx.coupon.updateMany({
    where: { id: coupon.id, usedCount: coupon.usedCount, active: true },
    data: { usedCount: { increment: 1 } },
  });
  if (res.count === 0) throw new CouponError("This coupon was just used up. Please try again.");
}
