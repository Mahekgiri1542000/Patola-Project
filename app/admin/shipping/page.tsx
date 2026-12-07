import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { ANYWHERE, countryName, parseCountries, shippableCountries, zoneFor } from "@/lib/shipping-rates";
import { toZone } from "@/lib/shipping-zones";
import { ZoneForm, type ZoneRow } from "@/components/admin/ShippingForms";
import { toggleZone } from "./actions";

export const metadata = { title: "Shipping" };

export default async function AdminShipping() {
  await requirePermission("shipping");
  const [rows, byZone, byCountry] = await Promise.all([
    prisma.shippingZone.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    prisma.order.groupBy({ by: ["shippingZone"], _count: true }),
    prisma.order.groupBy({ by: ["country"], where: { NOT: { country: "IN" } }, _count: true, orderBy: { _count: { country: "desc" } }, take: 8 }),
  ]);
  const counts = new Map(byZone.map((g) => [g.shippingZone, g._count]));
  const zones: ZoneRow[] = rows.map((r) => ({
    id: r.id, name: r.name, countries: parseCountries(r.countries), fee: r.fee, perExtraItem: r.perExtraItem, freeAbove: r.freeAbove,
    minDays: r.minDays, maxDays: r.maxDays, codAllowed: r.codAllowed, active: r.active, sortOrder: r.sortOrder, orders: counts.get(r.name) ?? 0,
  }));
  // Which zone each country is already in, so the editor greys it out elsewhere.
  const takenBy = (except?: string) => {
    const m: Record<string, string> = {};
    for (const z of zones) if (z.id !== except) for (const c of z.countries) m[c] = z.name;
    return m;
  };
  const live = rows.filter((r) => r.active).map(toZone);
  const open = shippableCountries(live);
  const india = zoneFor(live, "IN");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl text-maroon">Shipping</h1>
        <p className="max-w-3xl text-sm text-muted">
          Where you deliver and what it costs. Each zone is a group of countries with one delivery charge. Checkout shows only countries in a zone that is on,
          adds the charge to the order, and offers cash on delivery only where the zone allows it. Orders outside India are paid by a payment link your team sends.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card p-4">
          <p className="text-xs tracking-wider text-muted uppercase">Delivering to</p>
          <p className="mt-1 text-2xl">{open.length} {open.length === 1 ? "country" : "countries"}</p>
          <p className="mt-1 text-xs text-muted">{open.length <= 6 ? open.map((c) => countryName(c)).join(", ") : `${open.slice(0, 5).map((c) => countryName(c)).join(", ")} and ${open.length - 5} more`}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs tracking-wider text-muted uppercase">India</p>
          <p className="mt-1 text-2xl">{!india ? "Not delivering" : india.fee === 0 ? "Free delivery" : `From ₹${india.fee}`}</p>
          {!india && <p className="mt-1 text-xs text-[#7d1b1b]">No zone that is on covers India, so Indian customers can't check out.</p>}
        </div>
        <div className="card p-4">
          <p className="text-xs tracking-wider text-muted uppercase">Orders from abroad</p>
          <p className="mt-1 text-2xl">{byCountry.reduce((n, g) => n + g._count, 0)}</p>
          <p className="mt-1 text-xs text-muted">{byCountry.map((g) => `${countryName(g.country)} ${g._count}`).join(" · ") || "None yet"}</p>
        </div>
      </div>

      <div className="space-y-4">
        {zones.length === 0 && <p className="card p-6 text-sm text-muted">No zones yet. Checkout falls back to free delivery in India only until you add one.</p>}
        {zones.map((z) => (
          <ZoneForm key={z.id} zone={z} taken={takenBy(z.id)}>
            <form action={toggleZone}>
              <input type="hidden" name="id" value={z.id} />
              <button className={`btn btn-sm ${z.active ? "btn-outline" : "btn-gold"}`}>{z.active ? "Switch off" : "Switch on"}</button>
            </form>
          </ZoneForm>
        ))}
      </div>

      <div>
        <h2 className="mb-3 font-display text-2xl">Add a zone</h2>
        <ZoneForm taken={takenBy()} />
      </div>
      <p className="text-xs text-muted">Charges are in rupees. Customers paying in another currency see an estimate next to the rupee amount. {zones.some((z) => z.countries.includes(ANYWHERE)) ? "" : "Tip: a zone with “Every other country” catches the rest of the list."}</p>
    </div>
  );
}
