# GUJ Patolas — Handwoven Patola e-commerce

Next.js 15 (App Router) + React 19 + Prisma + Tailwind CSS 4.

## Quick start

```bash
npm install
cp .env.example .env      # then set AUTH_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
npm run setup             # creates the database and seeds categories, products, demo orders
npm run dev               # http://localhost:3000 (Next.js + live-chat WebSocket, see server.mjs)
```

Sign in at `/account/login` with `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Admins **must** turn on
two-factor authentication (Google Authenticator, Microsoft Authenticator, Authy…) before `/admin` opens.

The seed adds 24 demo orders for `demo.customer@example.com` so the dashboard has data. Delete them before launch.

## What's inside

| Area | Path |
|---|---|
| Storefront: home, shop with filters/search/sort, product page, cart, checkout | `app/(store)` |
| Customer account: orders, order detail, security (2FA, password, sign out everywhere) | `app/(store)/account` |
| Admin: dashboard, orders, products, categories, customers, security log | `app/admin` |
| Server actions for admin CRUD (each starts with `requireAdmin()`) | `app/admin/actions.ts` |
| Auth, 2FA, lockout, sessions | `app/(store)/account/actions.ts`, `lib/auth.ts`, `lib/session.ts` |
| Firewall, rate limits, CSRF, CSP, route guards | `middleware.ts`, `lib/waf.ts`, `lib/rate-limit.ts` |
| Image upload (magic-byte checked) and serving | `app/api/admin/upload`, `app/uploads/[file]` |

## Security

- **Firewall (WAF)** in middleware: blocks SQL injection, XSS, path traversal, command injection, null bytes,
  scanner user agents (sqlmap, nikto…), probe paths (`/wp-admin`, `/.env`, `/.git`…), and an IP blocklist (`FIREWALL_BLOCKED_IPS`).
- **Rate limiting**: 400 req/min per IP, 60 writes/min, 10 sign-ins / 15 min per IP and per email, 5 sign-ups/hour, 5 orders / 10 min.
- **Account lockout** for 15 minutes after 5 failed password or 2FA attempts.
- **2FA (TOTP)**: required for admins, optional for customers. Secrets are AES-256-GCM encrypted at rest. Each code works once (replay-protected).
  8 one-time backup codes, stored as SHA-256 hashes.
- **Sessions**: HS256 JWT in an `httpOnly` cookie (`Secure` in production), 8-hour expiry, re-checked against the DB on every request.
  Changing your password, turning on 2FA or "sign out everywhere" revokes all other sessions.
- **CSRF**: every POST must come from the site's own origin. SameSite cookies.
- **Headers**: per-request CSP nonce with `strict-dynamic`, HSTS, `X-Frame-Options: DENY`, nosniff, Referrer-Policy, Permissions-Policy, COOP.
- **Input**: zod validation on every form; Prisma parameterised queries; React escapes output.
- **Orders**: prices and stock always come from the database, never the browser. Stock is decremented atomically, so two buyers cannot both get the last piece.
- **Audit log** of sign-ins, failures, lockouts, 2FA changes and every admin change, with IP (`/admin/security`).

## Before going live

1. **Database**: switch `prisma/schema.prisma` to `postgresql` and set `DATABASE_URL`.
2. **HTTPS**: deploy behind HTTPS (Vercel, or Nginx + Let's Encrypt). Put Cloudflare in front for DDoS protection and a managed WAF;
   the in-app firewall is a second layer, not a replacement.
3. **Real client IP**: `x-forwarded-for` is trusted for rate limits and logs. Make sure your proxy overwrites it.
4. **Multiple servers**: the rate limiter is in memory. Move it to Redis (e.g. Upstash) if you run more than one instance.
5. **Uploads**: images are stored in `./uploads`. Use S3/Cloudinary on serverless hosts.
6. **Payments**: managed in Admin → Payments: cash on delivery, UPI (with the shop's UPI ID and a QR code), a payment link
   for orders abroad, and Razorpay for online payments. For Razorpay, paste live keys and a webhook secret there, and point a
   Razorpay webhook (`payment.captured`, `order.paid`) at `https://<your domain>/api/webhooks/razorpay`.
7. Replace the placeholder marketing copy (testimonials, "40+ weaver families", certifications) with real content.
8. Remove the demo orders and demo customer.
