import { prisma } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Security log" };

const DANGER = /failed|locked|revoked|disabled/;

export default async function SecurityLog({ searchParams }: { searchParams: Promise<{ action?: string }> }) {
  await requirePermission("security");
  const { action } = await searchParams;
  const day = new Date(Date.now() - 86_400_000);
  const [logs, failed24, locked, admins2fa, admins] = await Promise.all([
    prisma.auditLog.findMany({
      where: action ? { action: { startsWith: action } } : undefined,
      orderBy: { createdAt: "desc" },
      take: 300,
      include: { user: { select: { email: true } } },
    }),
    prisma.auditLog.count({ where: { action: { in: ["login.failed", "2fa.failed"] }, createdAt: { gte: day } } }),
    prisma.user.count({ where: { lockedUntil: { gt: new Date() } } }),
    prisma.user.count({ where: { role: "ADMIN", totpEnabled: true } }),
    prisma.user.count({ where: { role: "ADMIN" } }),
  ]);

  const filters = ["", "login", "2fa", "account", "order", "product", "password", "sessions"];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl text-maroon">Security log</h1>
        <p className="text-sm text-muted">Every sign-in, 2FA event and admin change is recorded with the time and IP address.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card p-5"><p className="text-xs tracking-wider text-muted uppercase">Failed sign-ins (24h)</p><p className="mt-2 font-display text-3xl">{failed24}</p></div>
        <div className="card p-5"><p className="text-xs tracking-wider text-muted uppercase">Accounts locked now</p><p className="mt-2 font-display text-3xl">{locked}</p></div>
        <div className="card p-5"><p className="text-xs tracking-wider text-muted uppercase">Admins with 2FA</p><p className="mt-2 font-display text-3xl">{admins2fa} / {admins}</p></div>
      </div>
      <div className="card space-y-1 p-5 text-sm">
        <h2 className="mb-2 font-display text-lg text-maroon">Active protections</h2>
        <ul className="grid gap-1 sm:grid-cols-2">
          {[
            "Firewall: SQL injection, XSS, path traversal, command injection, scanner bots",
            "Rate limits: 400 req/min per IP, 60 writes/min, 10 sign-ins per 15 min",
            "Account lockout after 5 failed attempts (15 min)",
            "Mandatory TOTP 2FA for admins, optional for customers",
            "Per-request CSP nonce, HSTS, X-Frame-Options DENY",
            "Same-origin check on every POST (CSRF)",
            "bcrypt password hashing, AES-256-GCM encrypted 2FA secrets",
            "Server-side price & stock checks on every order",
          ].map((t) => <li key={t}>✓ {t}</li>)}
        </ul>
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        {filters.map((f) => (
          <a key={f} href={f ? `?action=${f}` : "?"} className={`px-3 py-1.5 font-mono text-[11px] tracking-[0.08em] uppercase ${(action ?? "") === f ? "bg-ink text-ivory" : "border border-line bg-paper"}`}>{f || "All"}</a>
        ))}
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-sand/50 text-left text-xs tracking-wider text-muted uppercase">
            <tr><th className="p-3">When</th><th className="p-3">Event</th><th className="p-3">User</th><th className="p-3">IP</th><th className="p-3">Detail</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {logs.map((l) => (
              <tr key={l.id} className={DANGER.test(l.action) ? "bg-[#fdf3f3]" : ""}>
                <td className="p-3 whitespace-nowrap">{formatDateTime(l.createdAt)}</td>
                <td className={`p-3 font-mono text-xs ${DANGER.test(l.action) ? "font-semibold text-[#8a1c1c]" : ""}`}>{l.action}</td>
                <td className="p-3">{l.user?.email ?? "—"}</td>
                <td className="p-3 font-mono text-xs">{l.ip}</td>
                <td className="max-w-xs truncate p-3 text-muted">{l.detail}</td>
              </tr>
            ))}
            {logs.length === 0 && <tr><td colSpan={5} className="p-10 text-center text-muted">No events yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
