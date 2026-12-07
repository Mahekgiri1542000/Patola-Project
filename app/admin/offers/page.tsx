import Link from "next/link";
import { prisma } from "@/lib/db";
import { formatDate, formatINR } from "@/lib/format";
import { requirePermission } from "@/lib/auth";
import { offerLabel, tEn } from "@/lib/offers";
import { deleteOffer, toggleOffer } from "./actions";

export const metadata = { title: "Offers" };

function state(o: { active: boolean; startsAt: Date | null; endsAt: Date | null }, now: Date) {
  if (!o.active) return ["Paused", "bg-sand text-muted"];
  if (o.endsAt && o.endsAt < now) return ["Ended", "bg-sand text-muted"];
  if (o.startsAt && o.startsAt > now) return ["Scheduled", "bg-marigold-soft text-[#7a5300]"];
  return ["Running", "bg-teal-soft text-teal"];
}

export default async function AdminOffers({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await requirePermission("coupons");
  const { saved } = await searchParams;
  const now = new Date();
  const [offers, stats, categories, products] = await Promise.all([
    prisma.offer.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.order.groupBy({ by: ["offerId"], where: { offerId: { not: null }, status: { not: "CANCELLED" } }, _sum: { offerDiscount: true, total: true }, _count: true }),
    prisma.category.findMany({ select: { id: true, name: true } }),
    prisma.product.findMany({ where: { id: { in: (await prisma.offer.findMany({ select: { productId: true } })).flatMap((o) => (o.productId ? [o.productId] : [])) } }, select: { id: true, name: true } }),
  ]);
  const byOffer = new Map(stats.map((s) => [s.offerId, s]));
  const name = (id: string | null, list: { id: string; name: string }[]) => list.find((x) => x.id === id)?.name ?? "(deleted)";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl text-maroon">Offers</h1>
          <p className="max-w-3xl text-sm text-muted">
            Automatic deals, applied at checkout without a code: buy X get Y (BOGO), quantity discounts and spend &amp; save. When several apply, the customer gets the
            one that saves most. For codes use <Link href="/admin/coupons" className="underline">Coupons</Link>; for a set sold at one price, make a <Link href="/admin/products/new" className="underline">bundle product</Link>.
          </p>
        </div>
        <Link href="/admin/offers/new" className="btn btn-gold">New offer</Link>
      </div>
      {saved && <p className="alert-ok">Offer created.</p>}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-sand/50 text-left text-xs tracking-wider text-muted uppercase">
            <tr><th className="p-3">Offer</th><th className="p-3">Applies to</th><th className="p-3">Dates</th><th className="p-3 text-right">Orders</th><th className="p-3 text-right">Saved customers</th><th className="p-3">Status</th><th className="p-3" /></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {offers.length === 0 && (
              <tr><td colSpan={7} className="p-8 text-center text-muted">No offers yet. <Link href="/admin/offers/new" className="text-teal underline">Create a buy-one-get-one or spend &amp; save offer</Link>.</td></tr>
            )}
            {offers.map((o) => {
              const s = byOffer.get(o.id);
              const [label, cls] = state(o, now);
              return (
                <tr key={o.id} className="align-top">
                  <td className="p-3">
                    <Link href={`/admin/offers/${o.id}`} className="font-medium hover:text-maroon">{o.name}</Link>
                    <p className="text-xs text-muted">{offerLabel(o, tEn, formatINR)}{o.showOnProduct ? " · shown on products" : ""}</p>
                  </td>
                  <td className="p-3">{o.productId ? name(o.productId, products) : o.categoryId ? name(o.categoryId, categories) : "Everything"}</td>
                  <td className="p-3 text-xs text-muted">{o.startsAt || o.endsAt ? `${o.startsAt ? formatDate(o.startsAt) : "now"} – ${o.endsAt ? formatDate(o.endsAt) : "no end"}` : "Always"}</td>
                  <td className="p-3 text-right tabular-nums">{s?._count ?? 0}</td>
                  <td className="p-3 text-right tabular-nums">{formatINR(s?._sum.offerDiscount ?? 0)}</td>
                  <td className="p-3"><span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${cls}`}>{label}</span></td>
                  <td className="p-3">
                    <div className="flex justify-end gap-3 text-xs">
                      <form action={toggleOffer}><input type="hidden" name="id" value={o.id} /><button className="text-teal underline">{o.active ? "Pause" : "Switch on"}</button></form>
                      <Link href={`/admin/offers/${o.id}`} className="text-teal underline">Edit</Link>
                      <form action={deleteOffer}><input type="hidden" name="id" value={o.id} /><button className="text-[#7d1b1b] underline" title="Delete">Delete</button></form>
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
