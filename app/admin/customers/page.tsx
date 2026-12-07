import { prisma } from "@/lib/db";
import { formatDate, formatINR } from "@/lib/format";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Customers" };

export default async function AdminCustomers({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requirePermission("customers");
  const { q } = await searchParams;
  const [users, spend] = await Promise.all([
    prisma.user.findMany({
      where: q ? { OR: [{ email: { contains: q } }, { name: { contains: q } }] } : undefined,
      orderBy: { createdAt: "desc" },
      take: 300,
      select: { id: true, name: true, email: true, role: true, totpEnabled: true, createdAt: true, lastLoginAt: true, lockedUntil: true, _count: { select: { orders: true } } },
    }),
    prisma.order.groupBy({ by: ["userId"], where: { status: { not: "CANCELLED" }, userId: { not: null } }, _sum: { total: true } }),
  ]);
  const spent = new Map(spend.map((s) => [s.userId, s._sum.total ?? 0]));
  const now = new Date();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl text-maroon">Customers</h1>
        <p className="text-sm text-muted">{users.length} accounts</p>
      </div>
      <form><input name="q" defaultValue={q} placeholder="Search name or email" className="input max-w-sm" /></form>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-sand/50 text-left text-xs tracking-wider text-muted uppercase">
            <tr><th className="p-3">Name</th><th className="p-3">Role</th><th className="p-3 text-right">Orders</th><th className="p-3 text-right">Lifetime spend</th><th className="p-3">2FA</th><th className="p-3">Joined</th><th className="p-3">Last sign-in</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="p-3">{u.name}<span className="block text-xs text-muted">{u.email}</span>{u.lockedUntil && u.lockedUntil > now && <span className="text-xs font-semibold text-[#8a1c1c]">Locked</span>}</td>
                <td className="p-3">{u.role === "ADMIN" ? <span className="font-semibold text-teal">Admin</span> : "Customer"}</td>
                <td className="p-3 text-right tabular-nums">{u._count.orders}</td>
                <td className="p-3 text-right tabular-nums">{formatINR(spent.get(u.id) ?? 0)}</td>
                <td className="p-3">{u.totpEnabled ? <span className="text-teal">✓ On</span> : <span className="text-muted">Off</span>}</td>
                <td className="p-3">{formatDate(u.createdAt)}</td>
                <td className="p-3">{u.lastLoginAt ? formatDate(u.lastLoginAt) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
