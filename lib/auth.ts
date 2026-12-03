import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "./db";
import { SESSION_COOKIE, signToken, verifyToken, type SessionPayload } from "./session";

const SESSION_HOURS = 8;

export async function getClientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export async function createSession(
  user: { id: string; role: string; sessionVersion: number },
  mfa: boolean,
) {
  const token = await signToken(
    { sub: user.id, role: user.role, mfa, ver: user.sessionVersion },
    `${SESSION_HOURS}h`,
  );
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  });
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Current user, re-checked against the DB on every request (revocation-aware). */
export const getCurrentUser = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const payload = await verifyToken<SessionPayload>(token);
  if (!payload) return null;
  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, email: true, name: true, phone: true, role: true, totpEnabled: true, sessionVersion: true },
  });
  if (!user || user.sessionVersion !== payload.ver) return null;
  return { ...user, mfa: payload.mfa === true };
});

export async function requireUser(next = "/account") {
  const user = await getCurrentUser();
  if (!user) redirect(`/account/login?next=${encodeURIComponent(next)}`);
  return user;
}

/** Admin with a 2FA-verified session. Call at the top of every admin action. */
export async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) redirect("/account/login?next=/admin");
  if (user.role !== "ADMIN") redirect("/");
  if (!user.totpEnabled || !user.mfa) redirect("/account/security?setup=required");
  return user;
}
