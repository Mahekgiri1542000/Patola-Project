import type { PrismaClient } from "@prisma/client";
import { prisma } from "./db";
import { parseCountries, type Zone } from "./shipping-rates";

type Row = { id: string; name: string; countries: string; fee: number; perExtraItem: number; freeAbove: number | null; minDays: number; maxDays: number; codAllowed: boolean };
export const toZone = (r: Row): Zone => ({
  id: r.id, name: r.name, countries: parseCountries(r.countries), fee: r.fee, perExtraItem: r.perExtraItem,
  freeAbove: r.freeAbove, minDays: r.minDays, maxDays: r.maxDays, codAllowed: r.codAllowed,
});

/** Zones customers can order to, in the admin's order. */
export async function activeZones(db: Pick<PrismaClient, "shippingZone"> = prisma): Promise<Zone[]> {
  const rows = await db.shippingZone.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  return rows.map(toZone);
}

/**
  Starting zones, created once when the table is empty. India keeps the shop's existing terms (free, COD).
  The international zones start switched off with example charges: the owner sets real prices, then turns them on.
*/
export const DEFAULT_ZONES = [
  { name: "India", countries: ["IN"], fee: 0, perExtraItem: 0, freeAbove: null, minDays: 3, maxDays: 7, codAllowed: true, active: true },
  { name: "Gulf countries", countries: ["AE", "SA", "QA", "KW", "OM", "BH"], fee: 2500, perExtraItem: 800, freeAbove: 60000, minDays: 6, maxDays: 10, codAllowed: false, active: false },
  { name: "USA, UK & Canada", countries: ["US", "GB", "CA"], fee: 3500, perExtraItem: 1000, freeAbove: 80000, minDays: 7, maxDays: 12, codAllowed: false, active: false },
  { name: "Rest of the world", countries: ["*"], fee: 4500, perExtraItem: 1200, freeAbove: null, minDays: 10, maxDays: 18, codAllowed: false, active: false },
];

export async function ensureShippingZones(db: Pick<PrismaClient, "shippingZone"> = prisma) {
  if ((await db.shippingZone.count()) > 0) return 0;
  for (const [i, z] of DEFAULT_ZONES.entries()) {
    await db.shippingZone.create({ data: { ...z, countries: JSON.stringify(z.countries), sortOrder: i } });
  }
  return DEFAULT_ZONES.length;
}
