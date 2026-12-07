import { NextResponse, type NextRequest } from "next/server";
import { getIp, inspectRequest } from "@/lib/waf";
import { rateLimit } from "@/lib/rate-limit";
import { SESSION_COOKIE, verifyToken, type SessionPayload } from "@/lib/session";

const PUBLIC_ACCOUNT = ["/account/login", "/account/register", "/account/verify-2fa"];

export async function middleware(req: NextRequest) {
  const ip = getIp(req);
  const { pathname } = req.nextUrl;

  // 1. Firewall
  const rule = inspectRequest(req);
  if (rule) {
    console.warn(`[firewall] blocked ${rule} ip=${ip} ${req.method} ${pathname}`);
    return new NextResponse("Request blocked by firewall", { status: 403 });
  }

  // 2. Rate limiting (global + stricter for mutations)
  const mutating = !["GET", "HEAD", "OPTIONS"].includes(req.method);
  const rl = mutating ? rateLimit(`m:${ip}`, 60, 60_000) : rateLimit(`g:${ip}`, 400, 60_000);
  if (!rl.ok) {
    return new NextResponse("Too many requests", { status: 429, headers: { "Retry-After": String(rl.retryAfter) } });
  }

  // 3. CSRF: mutating requests must come from our own origin.
  //    Server-to-server webhooks have no Origin; they authenticate with an HMAC signature instead.
  if (mutating && !pathname.startsWith("/api/webhooks/")) {
    const origin = req.headers.get("origin");
    const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
    let sameOrigin = false;
    try {
      sameOrigin = !!origin && new URL(origin).host === host;
    } catch {}
    if (!sameOrigin) return new NextResponse("Cross-origin request rejected", { status: 403 });
  }

  // 4. Route guards
  const session = await verifyToken<SessionPayload>(req.cookies.get(SESSION_COOKIE)?.value);
  const toLogin = () => {
    const url = new URL("/account/login", req.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  };
  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) {
    if (!session) return pathname.startsWith("/api") ? new NextResponse("Unauthorized", { status: 401 }) : toLogin();
    if (session.role !== "ADMIN") return new NextResponse("Forbidden", { status: 403 });
    if (!session.mfa) return NextResponse.redirect(new URL("/account/security?setup=required", req.url));
  }
  if (pathname.startsWith("/account") && !PUBLIC_ACCOUNT.includes(pathname) && !session) return toLogin();
  if (pathname === "/checkout" && !session) return toLogin();

  // 5. Content-Security-Policy with a per-request nonce
  const nonce = btoa(crypto.randomUUID());
  const dev = process.env.NODE_ENV !== "production";
  // Live chat's WebSocket on this same host (older browsers don't count ws/wss as 'self').
  const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "").replace(/[^a-zA-Z0-9.:\-\[\]]/g, "");
  const liveChat = host ? ` wss://${host} ws://${host}` : "";
  const csp = [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob: https:`,
    `font-src 'self'`,
    `connect-src 'self'${liveChat} https://*.razorpay.com${dev ? " ws: wss:" : ""}`,
    // Razorpay's payment window (online payments, Admin → Payments). Its script is loaded by ours, so 'strict-dynamic' allows it.
    `frame-src https://api.razorpay.com https://checkout.razorpay.com`,
    `frame-ancestors 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `object-src 'none'`,
    req.headers.get("x-forwarded-proto") === "https" || req.nextUrl.protocol === "https:" ? "upgrade-insecure-requests" : "",
  ]
    .filter(Boolean)
    .join("; ");

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  // Chat attachments (customer photos and PDFs) get a locked-down policy of their own: nothing in them may run.
  res.headers.set("Content-Security-Policy", pathname.startsWith("/api/chat/file/") ? "default-src 'none'; sandbox" : csp);
  if (pathname.startsWith("/admin") || pathname.startsWith("/account")) {
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("X-Robots-Tag", "noindex");
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
