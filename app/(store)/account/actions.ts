"use server";

import bcrypt from "bcryptjs";
import { authenticator } from "otplib";
import QRCode from "qrcode";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { createSession, destroySession, getClientIp, getCurrentUser, requireUser } from "@/lib/auth";
import { decrypt, encrypt, randomCode, sha256 } from "@/lib/crypto";
import { rateLimit } from "@/lib/rate-limit";
import { MFA_COOKIE, safeNext, signToken, verifyToken, type MfaPayload } from "@/lib/session";
import { loginSchema, passwordSchema, registerSchema, totpCodeSchema } from "@/lib/validators";
import { getT } from "@/lib/prefs";
import type { T } from "@/lib/i18n";

export type FormState = { error?: string; ok?: string } | undefined;

const MAX_FAILS = 5;
const LOCK_MINUTES = 15;
// Compared against when the email does not exist, so response time does not reveal accounts.
const DUMMY_HASH = bcrypt.hashSync("timing-equaliser-not-a-real-password", 12);

authenticator.options = { window: 1 };

// lib/validators.ts is shared with admin forms, so its English messages are mapped to dictionary keys here.
const ZOD_KEYS: Record<string, string> = {
  "Enter a valid email": "account.err.email",
  "Password must be at least 10 characters": "account.err.pwMin",
  "Password needs a letter": "account.err.pwLetter",
  "Password needs a number": "account.err.pwNumber",
  "Enter your name": "account.err.name",
  "Enter the 6-digit code or a backup code": "account.err.totpFormat",
};
const zodError = (t: T, issues: { message: string }[]) => t(ZOD_KEYS[issues[0]?.message] ?? "account.err.invalid");

async function recordFailure(userId: string, fails: number) {
  const lock = fails + 1 >= MAX_FAILS;
  await prisma.user.update({
    where: { id: userId },
    data: {
      failedLogins: lock ? 0 : { increment: 1 },
      lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : undefined,
    },
  });
  if (lock) await audit("account.locked", { userId });
}

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const t = await getT();
  const ip = await getClientIp();
  if (!rateLimit(`login:${ip}`, 10, 15 * 60_000).ok) return { error: t("account.err.tooMany15") };

  const parsed = loginSchema.safeParse({ email: fd.get("email"), password: fd.get("password") });
  if (!parsed.success) return { error: t("account.err.enterEmailPw") };
  const { email, password } = parsed.data;
  if (!rateLimit(`login-email:${email}`, 10, 15 * 60_000).ok) return { error: t("account.err.tooMany") };

  const user = await prisma.user.findUnique({ where: { email } });
  const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

  if (user?.lockedUntil && user.lockedUntil > new Date()) {
    return { error: t("account.err.locked", { n: LOCK_MINUTES }) };
  }
  if (!user || !valid) {
    if (user) await recordFailure(user.id, user.failedLogins);
    await audit("login.failed", { userId: user?.id, detail: email });
    return { error: t("account.err.badLogin") };
  }

  await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  const next = safeNext(fd.get("next"), user.role === "ADMIN" ? "/admin" : "/account");

  if (user.totpEnabled) {
    const token = await signToken({ sub: user.id, purpose: "mfa", next }, "5m");
    (await cookies()).set(MFA_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: 300,
    });
    redirect("/account/verify-2fa");
  }

  await createSession(user, false);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await audit("login.success", { userId: user.id });
  redirect(user.role === "ADMIN" ? "/account/security?setup=required" : next);
}

export async function verify2faAction(_: FormState, fd: FormData): Promise<FormState> {
  const t = await getT();
  const ip = await getClientIp();
  if (!rateLimit(`2fa:${ip}`, 10, 15 * 60_000).ok) return { error: t("account.err.tooMany15") };

  const jar = await cookies();
  const pending = await verifyToken<MfaPayload>(jar.get(MFA_COOKIE)?.value);
  if (!pending || pending.purpose !== "mfa") redirect("/account/login");

  const parsed = totpCodeSchema.safeParse(fd.get("code"));
  if (!parsed.success) return { error: zodError(t, parsed.error.issues) };
  const code = parsed.data;

  const user = await prisma.user.findUnique({ where: { id: pending.sub } });
  if (!user?.totpEnabled || !user.totpSecret) redirect("/account/login");
  if (user.lockedUntil && user.lockedUntil > new Date()) return { error: t("account.err.tempLocked") };

  let ok = false;
  let usedBackup = false;
  if (/^\d{6}$/.test(code)) {
    const delta = authenticator.checkDelta(code, decrypt(user.totpSecret));
    if (delta !== null) {
      const step = Math.floor(Date.now() / 30_000) + delta;
      // Each code works once: reject anything at or before the last accepted step.
      if (user.totpLastStep === null || step > user.totpLastStep) {
        ok = true;
        await prisma.user.update({ where: { id: user.id }, data: { totpLastStep: step } });
      }
    }
  } else {
    const hashes: string[] = JSON.parse(user.backupCodes || "[]");
    const h = sha256(code);
    if (hashes.includes(h)) {
      ok = usedBackup = true;
      await prisma.user.update({
        where: { id: user.id },
        data: { backupCodes: JSON.stringify(hashes.filter((x) => x !== h)) },
      });
    }
  }

  if (!ok) {
    await recordFailure(user.id, user.failedLogins);
    await audit("2fa.failed", { userId: user.id });
    return { error: t("account.err.badCode") };
  }

  jar.delete(MFA_COOKIE);
  await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lastLoginAt: new Date() } });
  await createSession(user, true);
  await audit(usedBackup ? "login.success.backup-code" : "login.success.2fa", { userId: user.id });
  redirect(safeNext(pending.next));
}

export async function registerAction(_: FormState, fd: FormData): Promise<FormState> {
  const t = await getT();
  const ip = await getClientIp();
  if (!rateLimit(`register:${ip}`, 5, 60 * 60_000).ok) return { error: t("account.err.tooManySignups") };

  const parsed = registerSchema.safeParse({ name: fd.get("name"), email: fd.get("email"), password: fd.get("password") });
  if (!parsed.success) return { error: zodError(t, parsed.error.issues) };
  const { name, email, password } = parsed.data;

  if (await prisma.user.findUnique({ where: { email } })) {
    return { error: t("account.err.exists") };
  }
  const user = await prisma.user.create({
    data: { name, email, passwordHash: await bcrypt.hash(password, 12) },
  });
  await audit("account.created", { userId: user.id });
  await createSession(user, false);
  redirect(safeNext(fd.get("next")));
}

export async function logoutAction() {
  const user = await getCurrentUser();
  if (user) await audit("logout", { userId: user.id });
  await destroySession();
  redirect("/");
}

// ---------- 2FA management ----------

export async function startTotpSetup(): Promise<{ qr: string; secret: string } | { error: string }> {
  const user = await requireUser("/account/security");
  const t = await getT();
  if (user.totpEnabled) return { error: t("account.err.alreadyOn") };
  const secret = authenticator.generateSecret();
  await prisma.user.update({ where: { id: user.id }, data: { totpSecret: encrypt(secret) } });
  const uri = authenticator.keyuri(user.email, "GUJ Patolas", secret);
  return { qr: await QRCode.toDataURL(uri, { margin: 1, width: 220 }), secret };
}

export async function confirmTotpSetup(
  _: { error?: string; backupCodes?: string[] } | undefined,
  fd: FormData,
): Promise<{ error?: string; backupCodes?: string[] }> {
  const sessionUser = await requireUser("/account/security");
  const t = await getT();
  const ip = await getClientIp();
  if (!rateLimit(`2fa-setup:${ip}`, 10, 15 * 60_000).ok) return { error: t("account.err.tooMany") };

  const user = await prisma.user.findUniqueOrThrow({ where: { id: sessionUser.id } });
  if (!user.totpSecret) return { error: t("account.err.restartSetup") };
  const code = String(fd.get("code") || "").trim();
  if (!/^\d{6}$/.test(code) || !authenticator.verify({ token: code, secret: decrypt(user.totpSecret) })) {
    return { error: t("account.err.codeMismatch") };
  }

  const backupCodes = Array.from({ length: 8 }, () => randomCode(10));
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      totpEnabled: true,
      totpLastStep: Math.floor(Date.now() / 30_000) + 1, // the setup code can't be reused to sign in
      backupCodes: JSON.stringify(backupCodes.map(sha256)),
      sessionVersion: { increment: 1 }, // sign out other sessions
    },
  });
  await createSession(updated, true);
  await audit("2fa.enabled", { userId: user.id });
  return { backupCodes };
}

export async function disableTotp(_: FormState, fd: FormData): Promise<FormState> {
  const sessionUser = await requireUser("/account/security");
  const t = await getT();
  if (sessionUser.role === "ADMIN") return { error: t("account.err.adminMandatory") };

  const user = await prisma.user.findUniqueOrThrow({ where: { id: sessionUser.id } });
  const code = String(fd.get("code") || "").trim();
  if (!user.totpSecret || !authenticator.verify({ token: code, secret: decrypt(user.totpSecret) })) {
    return { error: t("account.err.enterValidCode") };
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { totpEnabled: false, totpSecret: null, backupCodes: null, totpLastStep: null },
  });
  await audit("2fa.disabled", { userId: user.id });
  return { ok: t("account.ok.2faOff") };
}

export async function changePassword(_: FormState, fd: FormData): Promise<FormState> {
  const sessionUser = await requireUser("/account/security");
  const t = await getT();
  const ip = await getClientIp();
  if (!rateLimit(`pw:${ip}`, 5, 15 * 60_000).ok) return { error: t("account.err.tooMany") };

  const user = await prisma.user.findUniqueOrThrow({ where: { id: sessionUser.id } });
  if (!(await bcrypt.compare(String(fd.get("current") || ""), user.passwordHash))) {
    return { error: t("account.err.badCurrentPw") };
  }
  const parsed = passwordSchema.safeParse(fd.get("password"));
  if (!parsed.success) return { error: zodError(t, parsed.error.issues) };

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(parsed.data, 12), sessionVersion: { increment: 1 } },
  });
  await createSession(updated, sessionUser.mfa);
  await audit("password.changed", { userId: user.id });
  return { ok: t("account.ok.pwUpdated") };
}

export async function signOutEverywhere() {
  const user = await requireUser("/account/security");
  await prisma.user.update({ where: { id: user.id }, data: { sessionVersion: { increment: 1 } } });
  await audit("sessions.revoked", { userId: user.id });
  await destroySession();
  redirect("/account/login");
}
