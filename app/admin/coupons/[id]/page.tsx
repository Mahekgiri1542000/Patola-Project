import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { formatDateTime, formatINR } from "@/lib/format";
import { CouponForm } from "@/components/admin/CouponForm";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Edit coupon" };

export default async function EditCoupon({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("coupons");
  const { id } = await params;
  const [coupon, categories] = await Promise.all([
    prisma.coupon.findUnique({ where: { id }, include: { orders: { orderBy: { createdAt: "desc" }, take: 10, select: { id: true, orderNumber: true, name: true, discount: true, total: true, createdAt: true, status: true } } } }),
    prisma.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
  ]);
  if (!coupon) notFound();
  const { orders, ...c } = coupon;

  return (
    <div className="space-y-6">
      <Link href="/admin/coupons" className="text-sm text-muted hover:text-maroon">← Coupons</Link>
      <h1 className="font-mono text-4xl tracking-wider text-maroon">{c.code}</h1>
      <CouponForm categories={categories} coupon={{ ...c, startsAt: c.startsAt?.toISOString() ?? null, endsAt: c.endsAt?.toISOString() ?? null }} />
      {orders.length > 0 && (
        <section className="card overflow-x-auto">
          <h2 className="p-4 font-display text-lg text-maroon">Latest orders with this code</h2>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-line">
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className="p-3"><Link href={`/admin/orders/${o.id}`} className="font-mono hover:text-maroon">{o.orderNumber}</Link></td>
                  <td className="p-3">{o.name}</td>
                  <td className="p-3 text-muted">{formatDateTime(o.createdAt)}</td>
                  <td className="p-3 text-right text-teal tabular-nums">−{formatINR(o.discount)}</td>
                  <td className="p-3 text-right tabular-nums">{formatINR(o.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
