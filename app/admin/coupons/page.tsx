import Link from "next/link";
import { prisma } from "@/lib/db";
import { describeCoupon, formatDate, formatINR } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { deleteCoupon, toggleCoupon } from "../actions";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Coupons" };

function couponState(c: { active: boolean; startsAt: Date | null; endsAt: Date | null; usageLimit: number | null; usedCount: number }, now: Date) {
  if (!c.active) return "PAUSED";
  if (c.endsAt && c.endsAt < now) return "EXPIRED";
  if (c.startsAt && c.startsAt > now) return "SCHEDULED";
  if (c.usageLimit !== null && c.usedCount >= c.usageLimit) return "USED UP";
  return "ACTIVE";
}

export default async function AdminCoupons({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await requirePermission("coupons");
  const { saved } = await searchParams;
  const now = new Date();
  const [coupons, savings] = await Promise.all([
    prisma.coupon.findMany({ orderBy: { createdAt: "desc" }, include: { category: { select: { name: true } } } }),
    prisma.order.groupBy({ by: ["couponId"], where: { couponId: { not: null }, status: { not: "CANCELLED" } }, _sum: { discount: true, total: true }, _count: true }),
  ]);
  const stats = new Map(savings.map((s) => [s.couponId, s]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl text-maroon">Coupons</h1>
          <p className="text-sm text-muted">Discount codes customers enter at checkout. For a sale price on one product, set its compare-at price instead.</p>
        </div>
        <Link href="/admin/coupons/new" className="btn btn-gold">New coupon</Link>
      </div>
      {saved && <p className="alert-ok">Coupon created.</p>}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-sand/50 text-left text-xs tracking-wider text-muted uppercase">
            <tr>
              <th className="p-3">Code</th><th className="p-3">Offer</th><th className="p-3">Valid</th>
              <th className="p-3 text-right">Used</th><th className="p-3 text-right">Sales</th><th className="p-3 text-right">Discount given</th>
              <th className="p-3">Status</th><th className="p-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {coupons.length === 0 && (
              <tr><td colSpan={8} className="p-8 text-center text-muted">No coupons yet. <Link href="/admin/coupons/new" className="text-teal underline">Create your first one</Link>.</td></tr>
            )}
            {coupons.map((c) => {
              const s = stats.get(c.id);
              const st = couponState(c, now);
              return (
                <tr key={c.id} className="align-top">
                  <td className="p-3">
                    <Link href={`/admin/coupons/${c.id}`} className="font-mono font-medium tracking-wider hover:text-maroon">{c.code}</Link>
                    {c.showOnProduct && <span className="ml-2 rounded bg-marigold-soft px-1.5 py-0.5 text-[10px] text-[#7a5300]">public</span>}
                  </td>
                  <td className="p-3">
                    {describeCoupon(c)}
                    {c.category && <span className="block text-xs text-muted">Only {c.category.name}</span>}
                  </td>
                  <td className="p-3 text-xs text-muted">
                    {c.startsAt ? formatDate(c.startsAt) : "Now"} → {c.endsAt ? formatDate(c.endsAt) : "no end"}
                  </td>
                  <td className="p-3 text-right tabular-nums">{c.usedCount}{c.usageLimit ? ` / ${c.usageLimit}` : ""}</td>
                  <td className="p-3 text-right tabular-nums">{s ? formatINR(s._sum.total ?? 0) : "—"}</td>
                  <td className="p-3 text-right tabular-nums">{s ? formatINR(s._sum.discount ?? 0) : "—"}</td>
                  <td className="p-3"><StatusBadge status={st} /></td>
                  <td className="p-3">
                    <div className="flex justify-end gap-2">
                      <Link href={`/admin/coupons/${c.id}`} className="btn btn-outline btn-sm">Edit</Link>
                      <form action={toggleCoupon}><input type="hidden" name="id" value={c.id} /><button className="btn btn-outline btn-sm">{c.active ? "Pause" : "Activate"}</button></form>
                      {c.usedCount === 0 && (
                        <form action={deleteCoupon}><input type="hidden" name="id" value={c.id} /><button className="btn btn-outline btn-sm" title="Delete">✕</button></form>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
