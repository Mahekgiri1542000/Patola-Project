import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { formatDateTime, formatINR, ORDER_STATUSES } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Orders" };

type SP = { status?: string; q?: string; from?: string; to?: string };

export default async function AdminOrders({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("orders");
  const sp = await searchParams;
  const status = ORDER_STATUSES.find((s) => s === sp.status);
  const from = sp.from ? new Date(sp.from) : undefined;
  const to = sp.to ? new Date(`${sp.to}T23:59:59`) : undefined;
  const where: Prisma.OrderWhereInput = {
    ...(status && { status }),
    ...(sp.q && { OR: [{ orderNumber: { contains: sp.q } }, { email: { contains: sp.q } }, { name: { contains: sp.q } }, { phone: { contains: sp.q } }] }),
    ...((from && !isNaN(+from)) || (to && !isNaN(+to)) ? { createdAt: { ...(from && !isNaN(+from) && { gte: from }), ...(to && !isNaN(+to) && { lte: to }) } } : {}),
  };
  const [orders, totals] = await Promise.all([
    prisma.order.findMany({ where, orderBy: { createdAt: "desc" }, take: 200, include: { _count: { select: { items: true } } } }),
    prisma.order.aggregate({ where: { ...where, status: status ?? { not: "CANCELLED" } }, _sum: { total: true }, _count: true }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl text-maroon">Orders</h1>
        <p className="text-sm text-muted">{totals._count} orders · {formatINR(totals._sum.total ?? 0)} {status ? "" : "(excluding cancelled)"}</p>
      </div>

      <div className="flex flex-wrap gap-2 text-sm">
        <Link href="/admin/orders" className={`px-3 py-1.5 font-mono text-[11px] tracking-[0.08em] uppercase ${!status ? "bg-ink text-ivory" : "bg-paper border border-line"}`}>All</Link>
        {ORDER_STATUSES.map((s) => (
          <Link key={s} href={`/admin/orders?status=${s}`} className={`px-3 py-1.5 font-mono text-[11px] tracking-[0.08em] uppercase ${status === s ? "bg-ink text-ivory" : "bg-paper border border-line"}`}>
            {s.charAt(0) + s.slice(1).toLowerCase()}
          </Link>
        ))}
      </div>

      <form className="flex flex-wrap items-end gap-3">
        {status && <input type="hidden" name="status" value={status} />}
        <div><label className="label" htmlFor="q">Search</label><input id="q" name="q" defaultValue={sp.q} placeholder="Order #, name, email, phone" className="input w-64" /></div>
        <div><label className="label" htmlFor="from">From</label><input id="from" name="from" type="date" defaultValue={sp.from} className="input" /></div>
        <div><label className="label" htmlFor="to">To</label><input id="to" name="to" type="date" defaultValue={sp.to} className="input" /></div>
        <button className="btn btn-outline btn-sm">Apply</button>
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-sand/50 text-left text-xs tracking-wider text-muted uppercase">
            <tr><th className="p-3">Order</th><th className="p-3">Placed</th><th className="p-3">Customer</th><th className="p-3">Items</th><th className="p-3 text-right">Total</th><th className="p-3">Payment</th><th className="p-3">Status</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {orders.map((o) => (
              <tr key={o.id} className="hover:bg-ivory">
                <td className="p-3"><Link href={`/admin/orders/${o.id}`} className="font-medium text-maroon underline">{o.orderNumber}</Link></td>
                <td className="p-3 whitespace-nowrap">{formatDateTime(o.createdAt)}</td>
                <td className="p-3">{o.name}<span className="block text-xs text-muted">{o.email}</span></td>
                <td className="p-3">{o._count.items}</td>
                <td className="p-3 text-right font-medium tabular-nums">{formatINR(o.total)}</td>
                <td className="p-3">{o.paymentMethod} <StatusBadge status={o.paymentStatus} /></td>
                <td className="p-3"><StatusBadge status={o.status} /></td>
              </tr>
            ))}
            {orders.length === 0 && <tr><td colSpan={7} className="p-10 text-center text-muted">No orders match.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
