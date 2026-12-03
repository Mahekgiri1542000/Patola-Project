"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { slugify } from "@/lib/format";
import { recordShipmentEvent } from "@/lib/shipping";
import {
  categorySchema,
  couponSchema,
  formToObject,
  orderUpdateSchema,
  productSchema,
  returnUpdateSchema,
  shipmentEventSchema,
  shipmentSchema,
} from "@/lib/validators";

export type AdminFormState = { error?: string; ok?: string } | undefined;

function uniqueError(e: unknown) {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
    const target = String((e.meta?.target as string[] | undefined)?.join(", ") ?? "field");
    return `That ${target} is already used by another item.`;
  }
  return null;
}

// ---------------- Products ----------------

export async function saveProduct(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const admin = await requireAdmin();
  const raw = formToObject(fd);
  let images: unknown = [];
  try {
    images = JSON.parse(raw.images ?? "[]");
  } catch {}

  const parsed = productSchema.safeParse({
    ...raw,
    featured: fd.get("featured") === "on",
    active: fd.get("active") === "on",
    images,
  });
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return { error: `${i.path.join(".") || "Form"}: ${i.message}` };
  }
  const { id, slug, images: imgs, compareAtPrice, ...data } = parsed.data;
  const record = {
    ...data,
    slug: slug || slugify(data.name),
    compareAtPrice: compareAtPrice || null,
    images: JSON.stringify(imgs),
  };

  try {
    if (id) {
      await prisma.product.update({ where: { id }, data: record });
      await audit("product.updated", { userId: admin.id, detail: `${record.sku} ${record.name}` });
    } else {
      await prisma.product.create({ data: record });
      await audit("product.created", { userId: admin.id, detail: `${record.sku} ${record.name}` });
    }
  } catch (e) {
    return { error: uniqueError(e) ?? "Could not save the product." };
  }
  revalidatePath("/", "layout");
  redirect("/admin/products?saved=1");
}

export async function deleteProduct(fd: FormData) {
  const admin = await requireAdmin();
  const id = String(fd.get("id") || "");
  const p = await prisma.product.findUnique({ where: { id }, include: { _count: { select: { orderItems: true } } } });
  if (!p) return;
  if (p._count.orderItems > 0) {
    // Keep sales history intact: hide instead of deleting.
    await prisma.product.update({ where: { id }, data: { active: false } });
    await audit("product.archived", { userId: admin.id, detail: p.sku });
  } else {
    await prisma.product.delete({ where: { id } });
    await audit("product.deleted", { userId: admin.id, detail: p.sku });
  }
  revalidatePath("/", "layout");
}

export async function quickStock(fd: FormData) {
  const admin = await requireAdmin();
  const id = String(fd.get("id") || "");
  const stock = Number(fd.get("stock"));
  if (!Number.isInteger(stock) || stock < 0 || stock > 100_000) return;
  await prisma.product.update({ where: { id }, data: { stock } });
  await audit("product.stock", { userId: admin.id, detail: `${id} → ${stock}` });
  revalidatePath("/admin/products");
}

// ---------------- Categories ----------------

export async function saveCategory(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const admin = await requireAdmin();
  const parsed = categorySchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, slug, ...data } = parsed.data;
  const record = { ...data, slug: slug || slugify(data.name) };
  try {
    if (id) await prisma.category.update({ where: { id }, data: record });
    else await prisma.category.create({ data: record });
  } catch (e) {
    return { error: uniqueError(e) ?? "Could not save the category." };
  }
  await audit(id ? "category.updated" : "category.created", { userId: admin.id, detail: record.name });
  revalidatePath("/", "layout");
  return { ok: id ? "Category updated." : "Category added." };
}

export async function deleteCategory(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const admin = await requireAdmin();
  const id = String(fd.get("id") || "");
  const count = await prisma.product.count({ where: { categoryId: id } });
  if (count > 0) return { error: `Move or delete its ${count} products first.` };
  await prisma.category.delete({ where: { id } }).catch(() => null);
  await audit("category.deleted", { userId: admin.id, detail: id });
  revalidatePath("/", "layout");
  return { ok: "Category deleted." };
}

// ---------------- Orders ----------------

export async function updateOrder(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const admin = await requireAdmin();
  const parsed = orderUpdateSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, status, paymentStatus } = parsed.data;

  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUniqueOrThrow({ where: { id }, include: { items: true } });
    // Return stock when an order is cancelled; take it again if un-cancelled.
    const delta = status === "CANCELLED" && order.status !== "CANCELLED" ? 1 : order.status === "CANCELLED" && status !== "CANCELLED" ? -1 : 0;
    if (delta !== 0) {
      for (const i of order.items) {
        if (i.productId) await tx.product.update({ where: { id: i.productId }, data: { stock: { increment: delta * i.quantity } } });
      }
      // A cancelled order gives its coupon use back.
      if (order.couponId) {
        await tx.coupon.updateMany({ where: { id: order.couponId, ...(delta > 0 ? { usedCount: { gt: 0 } } : {}) }, data: { usedCount: { increment: -delta } } });
      }
    }
    await tx.order.update({
      where: { id },
      data: {
        status,
        paymentStatus,
        shippedAt: status === "SHIPPED" && !order.shippedAt ? new Date() : undefined,
        deliveredAt: status === "DELIVERED" && !order.deliveredAt ? new Date() : undefined,
      },
    });
  });

  await audit("order.updated", { userId: admin.id, detail: `${id} → ${status}/${paymentStatus}` });
  revalidatePath("/admin", "layout");
  return { ok: "Order updated." };
}

// ---------------- Coupons ----------------

export async function saveCoupon(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const admin = await requireAdmin();
  const parsed = couponSchema.safeParse({
    ...formToObject(fd),
    showOnProduct: fd.get("showOnProduct") === "on",
    active: fd.get("active") === "on",
  });
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return { error: `${i.path.join(".") || "Form"}: ${i.message}` };
  }
  const { id, ...d } = parsed.data;
  const record = {
    ...d,
    description: d.description ?? null,
    maxDiscount: d.type === "PERCENT" ? (d.maxDiscount ?? null) : null,
    usageLimit: d.usageLimit ?? null,
    perCustomerLimit: d.perCustomerLimit ?? null,
    categoryId: d.categoryId ?? null,
  };
  try {
    if (id) await prisma.coupon.update({ where: { id }, data: record });
    else await prisma.coupon.create({ data: record });
  } catch (e) {
    return { error: uniqueError(e) ?? "Could not save the coupon." };
  }
  await audit(id ? "coupon.updated" : "coupon.created", { userId: admin.id, detail: record.code });
  revalidatePath("/admin/coupons");
  revalidatePath("/", "layout");
  if (!id) redirect("/admin/coupons?saved=1");
  return { ok: "Coupon saved." };
}

export async function toggleCoupon(fd: FormData) {
  const admin = await requireAdmin();
  const id = String(fd.get("id") || "");
  const c = await prisma.coupon.findUnique({ where: { id } });
  if (!c) return;
  await prisma.coupon.update({ where: { id }, data: { active: !c.active } });
  await audit(c.active ? "coupon.paused" : "coupon.activated", { userId: admin.id, detail: c.code });
  revalidatePath("/admin/coupons");
}

export async function deleteCoupon(fd: FormData) {
  const admin = await requireAdmin();
  const id = String(fd.get("id") || "");
  const c = await prisma.coupon.findUnique({ where: { id }, include: { _count: { select: { orders: true } } } });
  if (!c) return;
  // Used coupons are paused rather than deleted so order history keeps the link.
  if (c._count.orders > 0) await prisma.coupon.update({ where: { id }, data: { active: false } });
  else await prisma.coupon.delete({ where: { id } });
  await audit(c._count.orders > 0 ? "coupon.paused" : "coupon.deleted", { userId: admin.id, detail: c.code });
  revalidatePath("/admin/coupons");
}

// ---------------- Shipments ----------------

export async function saveShipment(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const admin = await requireAdmin();
  const parsed = shipmentSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, courier, trackingNumber, trackingUrl } = parsed.data;

  const order = await prisma.order.findUnique({ where: { id }, include: { _count: { select: { shipmentEvents: true } } } });
  if (!order) return { error: "Order not found." };
  if (order.status === "CANCELLED") return { error: "This order is cancelled." };

  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id },
      data: {
        courier,
        trackingNumber,
        trackingUrl: trackingUrl ?? null,
        status: ["PENDING", "CONFIRMED"].includes(order.status) ? "SHIPPED" : undefined,
        shippedAt: order.shippedAt ?? new Date(),
      },
    });
    if (order._count.shipmentEvents === 0) {
      await tx.shipmentEvent.create({ data: { orderId: id, status: "SHIPPED", note: `Handed to ${courier} · ${trackingNumber}` } });
    }
  });
  await audit("order.shipment", { userId: admin.id, detail: `${order.orderNumber} ${courier} ${trackingNumber}` });
  revalidatePath(`/admin/orders/${id}`);
  return { ok: "Shipment saved. The customer can now track it." };
}

export async function addShipmentEvent(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const admin = await requireAdmin();
  const parsed = shipmentEventSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, status, location, note, occurredAt } = parsed.data;
  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) return { error: "Order not found." };
  if (order.status === "CANCELLED") return { error: "This order is cancelled." };

  await recordShipmentEvent(order.id, { status, location, note, occurredAt: occurredAt ?? new Date(), source: "ADMIN" });
  await audit("order.tracking", { userId: admin.id, detail: `${order.orderNumber} ${status}` });
  revalidatePath(`/admin/orders/${id}`);
  return { ok: "Tracking update added." };
}

export async function deleteShipmentEvent(fd: FormData) {
  const admin = await requireAdmin();
  const id = String(fd.get("id") || "");
  const ev = await prisma.shipmentEvent.delete({ where: { id } }).catch(() => null);
  if (ev) {
    await audit("order.tracking.deleted", { userId: admin.id, detail: `${ev.orderId} ${ev.status}` });
    revalidatePath(`/admin/orders/${ev.orderId}`);
  }
}

// ---------------- Returns & refunds ----------------

export async function updateReturn(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const admin = await requireAdmin();
  const parsed = returnUpdateSchema.safeParse({ ...formToObject(fd), restock: fd.get("restock") === "on" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, status, refundAmount, refundRef, adminNote, restock } = parsed.data;

  const rr = await prisma.returnRequest.findUnique({ where: { id }, include: { order: { include: { items: true } } } });
  if (!rr) return { error: "Request not found." };
  if (refundAmount !== undefined && refundAmount > rr.order.total) return { error: `Refund can't be more than the order total (₹${rr.order.total}).` };
  if (status === "REFUNDED" && !refundAmount && !rr.refundAmount) return { error: "Enter the refund amount." };

  await prisma.$transaction(async (tx) => {
    let restocked = rr.restocked;
    // Put items back on the shelf once, when the piece is back with us.
    // (Cancellations were restocked when the order was cancelled.)
    if (restock && rr.type === "RETURN" && !rr.restocked && ["RECEIVED", "REFUNDED"].includes(status)) {
      for (const i of rr.order.items) {
        if (i.productId) await tx.product.update({ where: { id: i.productId }, data: { stock: { increment: i.quantity } } });
      }
      restocked = true;
    }
    await tx.returnRequest.update({
      where: { id },
      data: {
        status,
        refundAmount: refundAmount ?? rr.refundAmount,
        refundRef: refundRef ?? rr.refundRef,
        adminNote: adminNote ?? rr.adminNote,
        restocked,
      },
    });
    if (status === "REFUNDED") await tx.order.update({ where: { id: rr.orderId }, data: { paymentStatus: "REFUNDED" } });
  });

  await audit("return.updated", { userId: admin.id, detail: `${rr.order.orderNumber} → ${status}${refundAmount ? ` ₹${refundAmount}` : ""}` });
  revalidatePath("/admin/returns");
  revalidatePath(`/admin/orders/${rr.orderId}`);
  return { ok: "Return updated." };
}
