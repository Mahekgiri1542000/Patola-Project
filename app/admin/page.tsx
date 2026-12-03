import Link from "next/link";
import { prisma } from "@/lib/db";
import { formatDateTime, formatINR, ORDER_STATUSES } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { RevenueChart } from "@/components/admin/RevenueChart";

export const metadata = { title: "Dashboard" };

const LOW_STOCK = 3;

function Kpi({ label, value, sub, href }: { label: string; value: string; sub?: string; href?: string }) {
  const body = (
    <div className="card h-full p-5">
      <p className="text-xs font-medium tracking-wider text-muted uppercase">{label}</p>
      <p className="mt-2 font-display text-3xl text-ink">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </div>
  );
  return href ? <Link href={href} className="block hover:opacity-90">{body}</Link> : body;
}

export default async function Dashboard() {
  const now = new Date();
  const since30 = new Date(now.getTime() - 29 * 86_400_000);
  since30.setHours(0, 0, 0, 0);
  const notCancelled = { status: { not: "CANCELLED" } };

  const [allTime, last30, byStatus, customers, activeProducts, lowStock, recent, top, recentOrders30] = await Promise.all([
    prisma.order.aggregate({ where: notCancelled, _sum: { total: true }, _count: true }),
    prisma.order.aggregate({ where: { ...notCancelled, createdAt: { gte: since30 } }, _sum: { total: true }, _count: true }),
    prisma.order.groupBy({ by: ["status"], _count: true }),
    prisma.user.count({ where: { role: "CUSTOMER" } }),
    prisma.product.count({ where: { active: true } }),
    prisma.product.findMany({ where: { active: true, stock: { lte: LOW_STOCK } }, orderBy: { stock: "asc" }, take: 8, select: { id: true, name: true, stock: true, sku: true } }),
    prisma.order.findMany({ orderBy: { createdAt: "desc" }, take: 8 }),
    prisma.orderItem.groupBy({
      by: ["productId", "name"],
      where: { order: notCancelled },
      _sum: { quantity: true, price: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: 5,
    }),
    prisma.order.findMany({ where: { ...notCancelled, createdAt: { gte: since30 } }, select: { createdAt: true, total: true } }),
  ]);

  // Daily revenue series (fill empty days with 0)
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const series = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(since30.getTime() + i * 86_400_000);
    return { date: key(d), revenue: 0, orders: 0 };
  });
  const idx = new Map(series.map((s, i) => [s.date, i]));
  for (const o of recentOrders30) {
    const i = idx.get(key(o.createdAt));
    if (i !== undefined) { series[i].revenue += o.total; series[i].orders++; }
  }

  const revenue = allTime._sum.total ?? 0;
  const statusCount = Object.fromEntries(byStatus.map((s) => [s.status, s._count]));
  const pending = statusCount.PENDING ?? 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl text-maroon">Dashboard</h1>
          <p className="text-sm text-muted">Store performance at a glance. Cancelled orders are excluded from revenue.</p>
        </div>
        <Link href="/admin/products/new" className="btn btn-primary btn-sm">+ Add product</Link>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Revenue (30 days)" value={formatINR(last30._sum.total ?? 0)} sub={`${formatINR(revenue)} all time`} />
        <Kpi label="Orders (30 days)" value={String(last30._count)} sub={`${allTime._count} all time`} href="/admin/orders" />
        <Kpi label="Avg. order value" value={formatINR(allTime._count ? Math.round(revenue / allTime._count) : 0)} />
        <Kpi label="Awaiting action" value={String(pending)} sub="Pending orders" href="/admin/orders?status=PENDING" />
        <Kpi label="Customers" value={String(customers)} href="/admin/customers" />
        <Kpi label="Live products" value={String(activeProducts)} href="/admin/products" />
        <Kpi label="Low stock" value={String(lowStock.length)} sub={`${LOW_STOCK} or fewer left`} href="/admin/products?stock=low" />
        <Kpi label="Delivered" value={String(statusCount.DELIVERED ?? 0)} sub={`${statusCount.SHIPPED ?? 0} in transit`} />
      </div>

      <section className="card p-6">
        <h2 className="mb-4 text-xl text-maroon">Daily revenue, last 30 days</h2>
        <RevenueChart data={series} />
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card p-6">
          <h2 className="mb-4 text-xl text-maroon">Orders by status</h2>
          <ul className="space-y-2.5 text-sm">
            {ORDER_STATUSES.map((s) => (
              <li key={s} className="flex items-center justify-between">
                <Link href={`/admin/orders?status=${s}`}><StatusBadge status={s} /></Link>
                <span className="font-medium tabular-nums">{statusCount[s] ?? 0}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="card p-6">
          <h2 className="mb-4 text-xl text-maroon">Top sellers</h2>
          {top.length === 0 ? <p className="text-sm text-muted">No sales yet.</p> : (
            <ol className="space-y-3 text-sm">
              {top.map((t, i) => (
                <li key={`${t.productId}-${t.name}`} className="flex justify-between gap-3">
                  <span className="truncate"><span className="mr-2 text-muted">{i + 1}.</span>{t.name}</span>
                  <span className="shrink-0 font-medium tabular-nums">{t._sum.quantity} sold</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="card p-6">
          <h2 className="mb-4 text-xl text-maroon">Low stock</h2>
          {lowStock.length === 0 ? <p className="text-sm text-muted">Everything is well stocked.</p> : (
            <ul className="space-y-3 text-sm">
              {lowStock.map((p) => (
                <li key={p.id} className="flex justify-between gap-3">
                  <Link href={`/admin/products/${p.id}`} className="truncate hover:text-maroon">{p.name}</Link>
                  <span className={`shrink-0 font-semibold tabular-nums ${p.stock === 0 ? "text-[#8a1c1c]" : "text-[#7a5300]"}`}>{p.stock === 0 ? "Out" : `${p.stock} left`}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card overflow-x-auto">
        <div className="flex items-center justify-between p-6 pb-3">
          <h2 className="text-xl text-maroon">Recent orders</h2>
          <Link href="/admin/orders" className="text-sm text-maroon underline">All orders</Link>
        </div>
        <table className="w-full text-sm">
          <thead className="text-left text-xs tracking-wider text-muted uppercase">
            <tr><th className="px-6 py-2">Order</th><th className="px-6 py-2">Customer</th><th className="px-6 py-2">Placed</th><th className="px-6 py-2 text-right">Total</th><th className="px-6 py-2">Status</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {recent.map((o) => (
              <tr key={o.id} className="hover:bg-ivory">
                <td className="px-6 py-3"><Link href={`/admin/orders/${o.id}`} className="font-medium text-maroon">{o.orderNumber}</Link></td>
                <td className="px-6 py-3">{o.name}<span className="block text-xs text-muted">{o.city}</span></td>
                <td className="px-6 py-3">{formatDateTime(o.createdAt)}</td>
                <td className="px-6 py-3 text-right font-medium tabular-nums">{formatINR(o.total)}</td>
                <td className="px-6 py-3"><StatusBadge status={o.status} /></td>
              </tr>
            ))}
            {recent.length === 0 && <tr><td colSpan={5} className="px-6 py-8 text-center text-muted">No orders yet.</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  );
}
