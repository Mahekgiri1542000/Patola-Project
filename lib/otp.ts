import "server-only";
import { createHash, randomInt, timingSafeEqual } from "crypto";
import { prisma } from "./db";
import { rateLimit } from "./rate-limit";
import { signToken, verifyToken } from "./session";
import { deliverOtp } from "./notify";

/*
  Mobile-number check at checkout.
  CHECKOUT_OTP in .env: "cod" (default: cash-on-delivery orders only), "all", or "off".
  A number verified once by a customer stays verified for them for 180 days.
*/

const TTL_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;
const RESEND_AFTER_S = 30;
const REMEMBER_DAYS = 180;
const PURPOSE = "checkout";

export type OtpMode = "cod" | "all" | "off";
export const otpMode = (): OtpMode => {
  const v = (process.env.CHECKOUT_OTP || "cod").toLowerCase();
  return v === "all" || v === "off" ? v : "cod";
};
export const otpRequired = (paymentMethod: string) => otpMode() === "all" || (otpMode() === "cod" && paymentMethod === "COD");

const hash = (phone: string, code: string) => createHash("sha256").update(`${process.env.AUTH_SECRET}:otp:${phone}:${code}`).digest();
const validPhone = (p: string) => /^[6-9]\d{9}$/.test(p);

/** Numbers this customer has already verified recently: no code needed for them. */
export async function verifiedPhones(userId: string) {
  const rows = await prisma.otpCode.findMany({
    where: { userId, purpose: PURPOSE, consumedAt: { gt: new Date(Date.now() - REMEMBER_DAYS * 86_400_000) } },
    select: { target: true },
    distinct: ["target"],
  });
  return rows.map((r) => r.target);
}

export type IssueResult = { ok: true; resendIn: number } | { error: "phone" | "rate" | "cooldown" | "send"; resendIn?: number };

export async function issueCheckoutOtp(user: { id: string; email: string }, phone: string, lang: string): Promise<IssueResult> {
  if (!validPhone(phone)) return { error: "phone" };
  const last = await prisma.otpCode.findFirst({ where: { userId: user.id, purpose: PURPOSE, target: phone }, orderBy: { createdAt: "desc" } });
  const age = last ? (Date.now() - last.createdAt.getTime()) / 1000 : Infinity;
  if (age < RESEND_AFTER_S) return { error: "cooldown", resendIn: Math.ceil(RESEND_AFTER_S - age) };
  if (!rateLimit(`otp:${user.id}`, 5, 15 * 60_000).ok || !rateLimit(`otp-phone:${phone}`, 5, 15 * 60_000).ok) return { error: "rate" };

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  // Only one live code per number: older ones stop working.
  await prisma.otpCode.updateMany({ where: { userId: user.id, purpose: PURPOSE, target: phone, consumedAt: null }, data: { expiresAt: new Date() } });
  await prisma.otpCode.create({
    data: { purpose: PURPOSE, userId: user.id, target: phone, codeHash: hash(phone, code).toString("hex"), expiresAt: new Date(Date.now() + TTL_MS) },
  });
  try {
    await deliverOtp({ code, phone, email: user.email, lang });
  } catch {
    return { error: "send" };
  }
  return { ok: true, resendIn: RESEND_AFTER_S };
}

export type VerifyResult = { ok: true; token: string } | { error: "wrong"; left: number } | { error: "expired" | "phone" };

export async function verifyCheckoutOtp(userId: string, phone: string, code: string): Promise<VerifyResult> {
  if (!validPhone(phone)) return { error: "phone" };
  const row = await prisma.otpCode.findFirst({ where: { userId, purpose: PURPOSE, target: phone, consumedAt: null }, orderBy: { createdAt: "desc" } });
  if (!row || row.expiresAt < new Date() || row.attempts >= MAX_ATTEMPTS) return { error: "expired" };

  const ok = /^\d{6}$/.test(code) && timingSafeEqual(Buffer.from(row.codeHash, "hex"), hash(phone, code));
  if (!ok) {
    const updated = await prisma.otpCode.update({ where: { id: row.id }, data: { attempts: { increment: 1 } } });
    const left = MAX_ATTEMPTS - updated.attempts;
    return left > 0 ? { error: "wrong", left } : { error: "expired" };
  }
  // consumedAt guard: a code works once, even with two requests at the same moment.
  const res = await prisma.otpCode.updateMany({ where: { id: row.id, consumedAt: null }, data: { consumedAt: new Date() } });
  if (res.count === 0) return { error: "expired" };
  return { ok: true, token: await signToken({ purpose: "checkout-otp", sub: userId, phone }, "30m") };
}

/** True when this customer may place an order for this number without a fresh code. */
export async function phoneIsVerified(userId: string, phone: string, token: string | undefined) {
  const t = await verifyToken<{ purpose: string; sub: string; phone: string }>(token);
  if (t && t.purpose === "checkout-otp" && t.sub === userId && t.phone === phone) return true;
  return (await verifiedPhones(userId)).includes(phone);
}
