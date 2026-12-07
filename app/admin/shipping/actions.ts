"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { ANYWHERE, countryName, isCountry, parseCountries } from "@/lib/shipping-rates";
import type { AdminFormState } from "../actions";

const rupees = (max: number) => z.coerce.number({ message: "Enter an amount in rupees" }).int("Whole rupees only").min(0, "Can't be negative").max(max);

const zoneSchema = z
  .object({
    id: z.string().cuid().optional(),
    name: z.string().trim().min(2, "Give the zone a name").max(40, "Keep the name under 40 characters"),
    fee: rupees(100_000),
    perExtraItem: rupees(50_000),
    freeAbove: z.union([z.literal(""), rupees(10_000_000)]).transform((v) => (v === "" ? null : v)),
    minDays: z.coerce.number().int().min(0, "Days can't be negative").max(90),
    maxDays: z.coerce.number().int().min(0).max(120, "At most 120 days"),
    sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  })
  .refine((v) => v.maxDays >= v.minDays, { message: "The longest delivery time can't be shorter than the quickest." });

const revalidate = () => {
  revalidatePath("/admin/shipping");
  revalidatePath("/checkout");
};

export async function saveZone(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const me = await requirePermission("shipping");
  const parsed = zoneSchema.safeParse({
    id: fd.get("id") || undefined,
    name: fd.get("name"),
    fee: fd.get("fee"),
    perExtraItem: fd.get("perExtraItem") || 0,
    freeAbove: String(fd.get("freeAbove") ?? "").trim(),
    minDays: fd.get("minDays"),
    maxDays: fd.get("maxDays"),
    sortOrder: fd.get("sortOrder") || 0,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, ...z } = parsed.data;
  const countries = [...new Set(fd.getAll("country").map(String))].filter((c) => c === ANYWHERE || isCountry(c));
  if (!countries.length) return { error: "Tick at least one country (or “Every other country”)." };
  const codAllowed = fd.get("codAllowed") === "on";
  const active = fd.get("active") === "on";

  // A country belongs to one zone only, and there's at most one "every other country" zone.
  const others = await prisma.shippingZone.findMany({ where: id ? { NOT: { id } } : {}, select: { name: true, countries: true } });
  for (const o of others) {
    const taken = parseCountries(o.countries).filter((c) => countries.includes(c));
    if (taken.length) {
      const what = taken.map((c) => (c === ANYWHERE ? "“Every other country”" : countryName(c))).join(", ");
      return { error: `${what} ${taken.length === 1 ? "is" : "are"} already in the “${o.name}” zone. Remove ${taken.length === 1 ? "it" : "them"} there first.` };
    }
  }
  if (countries.includes(ANYWHERE) && countries.includes("IN")) return { error: "Keep India in its own zone, not in “Every other country”." };
  const clash = await prisma.shippingZone.findFirst({ where: { name: z.name, ...(id && { NOT: { id } }) } });
  if (clash) return { error: `There's already a zone called “${z.name}”.` };

  const data = { ...z, countries: JSON.stringify(countries), codAllowed, active };
  const detail = `${z.name}: ₹${z.fee}+₹${z.perExtraItem}/piece${z.freeAbove !== null ? `, free ≥ ₹${z.freeAbove}` : ""}, ${countries.join(" ")}${active ? "" : " (off)"}`;
  if (id) {
    const res = await prisma.shippingZone.updateMany({ where: { id }, data });
    if (!res.count) return { error: "That zone no longer exists." };
    await audit("shipping.updated", { userId: me.id, detail });
  } else {
    await prisma.shippingZone.create({ data });
    await audit("shipping.created", { userId: me.id, detail });
  }
  revalidate();
  return { ok: id ? "Saved. New charges apply to orders placed from now on." : `Zone “${z.name}” added.` };
}

export async function toggleZone(fd: FormData) {
  const me = await requirePermission("shipping");
  const zone = await prisma.shippingZone.findUnique({ where: { id: String(fd.get("id") ?? "") } });
  if (!zone) return;
  await prisma.shippingZone.update({ where: { id: zone.id }, data: { active: !zone.active } });
  await audit("shipping.updated", { userId: me.id, detail: `${zone.name} ${zone.active ? "switched off" : "switched on"}` });
  revalidate();
}

export async function deleteZone(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const me = await requirePermission("shipping");
  const zone = await prisma.shippingZone.findUnique({ where: { id: String(fd.get("id") ?? "") } });
  if (!zone) return { error: "That zone no longer exists." };
  await prisma.shippingZone.delete({ where: { id: zone.id } });
  await audit("shipping.deleted", { userId: me.id, detail: zone.name });
  revalidate();
  return { ok: `Zone “${zone.name}” deleted.` };
}
