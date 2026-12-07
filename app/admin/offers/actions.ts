"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { formToObject, offerSchema } from "@/lib/validators";
import type { AdminFormState } from "../actions";

/* Automatic offers (BOGO, quantity, spend & save). Same permission as coupons. */

const refresh = () => {
  revalidatePath("/admin/offers");
  revalidatePath("/", "layout");
};

export async function saveOffer(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const admin = await requirePermission("coupons");
  const parsed = offerSchema.safeParse({ ...formToObject(fd), showOnProduct: fd.get("showOnProduct") === "on", active: fd.get("active") === "on" });
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return { error: `${i.path.join(".") || "Form"}: ${i.message}` };
  }
  const { id, scope, ...d } = parsed.data;
  const record = {
    ...d,
    // Keep only the fields this kind of offer uses.
    buyQty: d.type === "CART" ? 1 : d.buyQty,
    getQty: d.type === "BOGO" ? d.getQty : 1,
    percent: d.type === "CART" && d.amountOff ? 0 : d.percent,
    amountOff: d.type === "CART" ? (d.amountOff ?? null) : null,
    minSubtotal: d.type === "CART" ? d.minSubtotal : 0,
    categoryId: scope === "category" ? (d.categoryId ?? null) : null,
    productId: scope === "product" ? (d.productId ?? null) : null,
  };
  if (record.categoryId && !(await prisma.category.findUnique({ where: { id: record.categoryId } }))) return { error: "That category no longer exists." };
  if (record.productId && !(await prisma.product.findUnique({ where: { id: record.productId } }))) return { error: "That product no longer exists." };
  if (id) {
    const res = await prisma.offer.updateMany({ where: { id }, data: record });
    if (!res.count) return { error: "That offer no longer exists." };
  } else {
    await prisma.offer.create({ data: record });
  }
  await audit(id ? "offer.updated" : "offer.created", { userId: admin.id, detail: `${record.name} (${record.type})${record.active ? "" : " off"}` });
  refresh();
  if (!id) redirect("/admin/offers?saved=1");
  return { ok: "Offer saved. It applies to orders placed from now on." };
}

export async function toggleOffer(fd: FormData) {
  const admin = await requirePermission("coupons");
  const o = await prisma.offer.findUnique({ where: { id: String(fd.get("id") ?? "") } });
  if (!o) return;
  await prisma.offer.update({ where: { id: o.id }, data: { active: !o.active } });
  await audit("offer.updated", { userId: admin.id, detail: `${o.name} ${o.active ? "paused" : "switched on"}` });
  refresh();
}

export async function deleteOffer(fd: FormData) {
  const admin = await requirePermission("coupons");
  const o = await prisma.offer.findUnique({ where: { id: String(fd.get("id") ?? "") } });
  if (!o) return;
  // Orders keep the offer's name and amount, so deleting it doesn't change their history.
  await prisma.offer.delete({ where: { id: o.id } });
  await audit("offer.deleted", { userId: admin.id, detail: o.name });
  refresh();
  redirect("/admin/offers");
}
