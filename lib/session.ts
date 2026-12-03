// Edge-safe token helpers (used by middleware and server code). No DB access here.
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "gp_session";
export const MFA_COOKIE = "gp_mfa";
const ISSUER = "guj-patolas";

export type SessionPayload = {
  sub: string;
  role: "ADMIN" | "CUSTOMER";
  mfa: boolean; // true only when this session passed a 2FA check
  ver: number; // must match User.sessionVersion
};

export type MfaPayload = { sub: string; purpose: "mfa"; next?: string };

function key() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("AUTH_SECRET must be set to 32+ characters");
  return new TextEncoder().encode(secret);
}

export async function signToken(payload: Record<string, unknown>, expiresIn: string) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(key());
}

export async function verifyToken<T>(token: string | undefined): Promise<T | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { issuer: ISSUER, algorithms: ["HS256"] });
    return payload as T;
  } catch {
    return null;
  }
}

/** Only allow same-site relative redirects ("/x", never "//evil.com" or "https://..."). */
export function safeNext(next: unknown, fallback = "/account"): string {
  if (typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
