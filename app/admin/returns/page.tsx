import Link from "next/link";
import { prisma } from "@/lib/db";
import { RETURN_STATUSES, formatDateTime, formatINR } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { ReturnUpdateForm } from "@/components/admin/ReturnUpdateForm";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Returns & refunds" };

const OPEN = ["REQUESTED", "APPROVED", "RECEIVED"];

export default async function AdminReturns({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requirePermission("returns");
  const { status } = await searchParams;
  const filter = status && (RETURN_STATUSES as readonly string[]).includes(status) ? status : null;

  const [requests, counts, refunded] = await Promise.all([
    prisma.returnRequest.findMany({
      where: filter ? { status: filter } : { status: { in: OPEN } },
      orderBy: { createdAt: filter ? "desc" : "asc" },
      take: 100,
      include: { order: { select: { id: true, orderNumber: true, name: true, phone: true, total: true, paymentMethod: true, items: { select: { name: true, quantity: true } } } } },
    }),
    prisma.returnRequest.groupBy({ by: ["status"], _count: true }),
    prisma.returnRequest.aggregate({ where: { status: "REFUNDED", updatedAt: { gte: new Date(Date.now() - 30 * 86_400_000) } }, _sum: { refundAmount: true }, _count: true }),
  ]);
  const count = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  const openCount = OPEN.reduce((n, s) => n + count(s), 0);

  const chip = (href: string, label: string, n: number, on: boolean) => (
    <Link key={label} href={href} className={`rounded-full border px-3 py-1 text-xs ${on ? "border-maroon bg-maroon text-ivory" : "border-line hover:border-maroon"}`}>
      {label} <span className="opacity-70">{n}</span>
    </Link>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl text-maroon">Returns &amp; refunds</h1>
        <p className="text-sm text-muted">
          Refunded in the last 30 days: <strong>{formatINR(refunded._sum.refundAmount ?? 0)}</strong> across {refunded._count} {refunded._count === 1 ? "order" : "orders"}.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {chip("/admin/returns", "Open", openCount, !filter)}
        {RETURN_STATUSES.map((s) => chip(`/admin/returns?status=${s}`, s.charAt(0) + s.slice(1).toLowerCase(), count(s), filter === s))}
      </div>

      {requests.length === 0 && <p className="card p-8 text-center text-muted">{filter ? "Nothing here." : "No open return or refund requests. 🎉"}</p>}

      <div className="space-y-4">
        {requests.map((r) => (
          <section key={r.id} className="card space-y-4 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-3">
                  <Link href={`/admin/orders/${r.order.id}`} className="font-mono font-medium hover:text-maroon">{r.order.orderNumber}</Link>
                  <StatusBadge status={r.status} />
                  <span className="text-xs text-muted">{r.type === "CANCEL" ? "Cancellation refund" : "Return"} · {formatDateTime(r.createdAt)}</span>
                </div>
                <p className="text-sm">
                  {r.order.name} · <a href={`tel:${r.order.phone}`} className="text-teal underline">{r.order.phone}</a> · {r.order.paymentMethod === "COD" ? "Cash on delivery" : r.order.paymentMethod === "LINK" ? "Payment link" : "UPI"} · {formatINR(r.order.total)}
                </p>
                <p className="text-xs text-muted">{r.order.items.map((i) => `${i.name} × ${i.quantity}`).join(", ")}</p>
              </div>
            </div>
            <div className="bg-sand/40 p-3 text-sm">
              <p className="font-medium">{r.reason}</p>
              {r.details && <p className="mt-1 text-muted">{r.details}</p>}
            </div>
            <ReturnUpdateForm key={`${r.status}-${r.restocked}-${r.refundAmount}`} r={r} orderTotal={r.order.total} />
          </section>
        ))}
      </div>
    </div>
  );
}
