"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { nextReturnStatuses, slugify } from "@/lib/format";
import { recordShipmentEvent } from "@/lib/shipping";
import { OutOfStock, returnStock, syncParents, takeStock } from "@/lib/bundles";
import { after } from "next/server";
import { notifyOrder, notifyReturn, type OrderEvent, type ReturnEvent } from "@/lib/notify";
import {
  categorySchema,
  couponSchema,
  formToObject,
  orderUpdateSchema,
  productSchema,
  componentsSchema,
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
  const admin = await requirePermission("products");
  const raw = formToObject(fd);
  let images: unknown = [];
  try {
    images = JSON.parse(raw.images ?? "[]");
  } catch {}

  // Bundles and groups take their stock (and a group its price) from their products.
  const type = ["BUNDLE", "GROUPED"].includes(String(raw.type)) ? String(raw.type) : "SIMPLE";
  if (type !== "SIMPLE") raw.stock = "0";
  if (type === "GROUPED") raw.price ||= "1";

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

  // The bundle's parts / the group's products.
  let parts: { productId: string; quantity: number }[] = [];
  if (type !== "SIMPLE") {
    const p = componentsSchema.safeParse((() => { try { return JSON.parse(raw.components ?? "[]"); } catch { return null; } })());
    if (!p.success) return { error: "Choose the products again: the list couldn't be read." };
    parts = p.data.filter((c) => c.productId !== id).map((c) => ({ ...c, quantity: type === "GROUPED" ? 1 : c.quantity }));
    const pieces = parts.reduce((n, c) => n + c.quantity, 0);
    if (type === "BUNDLE" && pieces < 2) return { error: "A bundle needs at least 2 pieces: add products or raise a quantity." };
    if (type === "GROUPED" && parts.length < 2) return { error: "A grouped product needs at least 2 products." };
    const found = await prisma.product.findMany({ where: { id: { in: parts.map((c) => c.productId) } }, select: { id: true, type: true, name: true } });
    if (found.length !== parts.length) return { error: "One of the chosen products no longer exists." };
    const nested = found.find((f) => f.type !== "SIMPLE");
    if (nested) return { error: `“${nested.name}” is itself a bundle or group; choose single products only.` };
  }
  if (id && type !== "SIMPLE") {
    const usedIn = await prisma.productLink.findFirst({ where: { childId: id }, include: { parent: { select: { name: true } } } });
    if (usedIn) return { error: `This product is part of “${usedIn.parent.name}”, so it must stay a single product.` };
  }

  const record = {
    ...data,
    type,
    slug: slug || slugify(data.name),
    compareAtPrice: compareAtPrice || null,
    images: JSON.stringify(imgs),
  };

  try {
    await prisma.$transaction(async (tx) => {
      const saved = id ? await tx.product.update({ where: { id }, data: record }) : await tx.product.create({ data: record });
      await tx.productLink.deleteMany({ where: { parentId: saved.id } });
      if (parts.length) {
        await tx.productLink.createMany({ data: parts.map((c, i) => ({ parentId: saved.id, childId: c.productId, quantity: c.quantity, sortOrder: i })) });
      }
      await syncParents(tx, [saved.id]);
    });
    const kind = type === "SIMPLE" ? "" : ` [${type.toLowerCase()}: ${parts.map((c) => `${c.quantity}×${c.productId}`).join(" ")}]`;
    await audit(id ? "product.updated" : "product.created", { userId: admin.id, detail: `${record.sku} ${record.name}${kind}` });
  } catch (e) {
    return { error: uniqueError(e) ?? "Could not save the product." };
  }
  revalidatePath("/", "layout");
  redirect("/admin/products?saved=1");
}

export async function deleteProduct(fd: FormData) {
  const admin = await requirePermission("products");
  const id = String(fd.get("id") || "");
  const p = await prisma.product.findUnique({ where: { id }, include: { _count: { select: { orderItems: true } } } });
  if (!p) return;
  if (p._count.orderItems > 0) {
    // Keep sales history intact: hide instead of deleting.
    await prisma.product.update({ where: { id }, data: { active: false } });
    await syncParents(prisma, [id]);
    await audit("product.archived", { userId: admin.id, detail: p.sku });
  } else {
    const parents = await prisma.productLink.findMany({ where: { childId: id }, select: { parentId: true } });
    await prisma.product.delete({ where: { id } });
    await syncParents(prisma, parents.map((l) => l.parentId));
    await audit("product.deleted", { userId: admin.id, detail: p.sku });
  }
  revalidatePath("/", "layout");
}

export async function quickStock(fd: FormData) {
  const admin = await requirePermission("products");
  const id = String(fd.get("id") || "");
  const stock = Number(fd.get("stock"));
  if (!Number.isInteger(stock) || stock < 0 || stock > 100_000) return;
  // A bundle's or group's stock comes from its products, so it can't be set by hand.
  const res = await prisma.product.updateMany({ where: { id, type: "SIMPLE" }, data: { stock } });
  if (!res.count) return;
  await syncParents(prisma, [id]);
  await audit("product.stock", { userId: admin.id, detail: `${id} → ${stock}` });
  revalidatePath("/admin/products");
}

// ---------------- Categories ----------------

export async function saveCategory(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const admin = await requirePermission("categories");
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
  const admin = await requirePermission("categories");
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
  const admin = await requirePermission("orders");
  const parsed = orderUpdateSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, status, paymentStatus } = parsed.data;
  const before = await prisma.order.findUnique({ where: { id }, select: { status: true } });

  const current = await prisma.order.findUnique({ where: { id }, include: { returns: true } });
  if (!current) return { error: "Order not found." };
  const reopening = current.status === "CANCELLED" && status !== "CANCELLED";
  // A cancelled order whose money has gone back can't be re-opened (it would need paying again).
  if (reopening && current.returns.some((r) => r.type === "CANCEL" && r.status === "REFUNDED")) {
    return { error: "This order was cancelled and refunded, so it can't be re-opened. Ask the customer to order again." };
  }

  try {
  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUniqueOrThrow({ where: { id }, include: { items: true, returns: true } });
    // Return stock when an order is cancelled; take it again (only if it's still there) when re-opened.
    const delta = status === "CANCELLED" && order.status !== "CANCELLED" ? 1 : order.status === "CANCELLED" && status !== "CANCELLED" ? -1 : 0;
    if (delta !== 0) {
      for (const i of order.items) {
        if (!i.productId) continue;
        if (delta > 0) await returnStock(tx, i.productId, i.quantity);
        else {
          const prod = await tx.product.findUnique({ where: { id: i.productId }, select: { id: true, name: true, type: true } });
          if (prod) await takeStock(tx, prod, i.quantity);
        }
      }
      // A cancelled order gives its coupon use back.
      if (order.couponId) {
        await tx.coupon.updateMany({ where: { id: order.couponId, ...(delta > 0 ? { usedCount: { gt: 0 } } : {}) }, data: { usedCount: { increment: -delta } } });
      }
      const open = order.returns.find((r) => r.status !== "REJECTED" && r.status !== "REFUNDED");
      if (delta > 0 && paymentStatus === "PAID" && !open) {
        // Cancelled after payment: record the refund that's owed, so it shows under Returns until it's paid back.
        await tx.returnRequest.create({ data: { orderId: id, type: "CANCEL", reason: "Cancelled by the shop", status: "APPROVED", refundAmount: order.total } });
      }
      if (delta < 0) {
        // Re-opened before the refund was paid: the refund is no longer owed.
        await tx.returnRequest.updateMany({ where: { orderId: id, type: "CANCEL", status: "APPROVED" }, data: { status: "REJECTED", adminNote: "Order re-opened by the shop" } });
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
  } catch (e) {
    if (e instanceof OutOfStock) return { error: `Can't re-open: not enough stock of “${e.product.name}” any more (${e.product.stock} left).` };
    throw e;
  }

  await audit("order.updated", { userId: admin.id, detail: `${id} → ${status}/${paymentStatus}` });
  // Tell the customer when the order moves to a new stage.
  const EVENT: Record<string, OrderEvent> = { CONFIRMED: "confirmed", SHIPPED: "shipped", DELIVERED: "delivered", CANCELLED: "cancelled" };
  if (before && before.status !== status && EVENT[status]) after(() => notifyOrder(id, EVENT[status]));
  revalidatePath("/admin", "layout");
  return { ok: "Order updated." };
}

// ---------------- Coupons ----------------

export async function saveCoupon(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const admin = await requirePermission("coupons");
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
  const admin = await requirePermission("coupons");
  const id = String(fd.get("id") || "");
  const c = await prisma.coupon.findUnique({ where: { id } });
  if (!c) return;
  await prisma.coupon.update({ where: { id }, data: { active: !c.active } });
  await audit(c.active ? "coupon.paused" : "coupon.activated", { userId: admin.id, detail: c.code });
  revalidatePath("/admin/coupons");
}

export async function deleteCoupon(fd: FormData) {
  const admin = await requirePermission("coupons");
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
  const admin = await requirePermission("orders");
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
  // First shipment, or a corrected tracking number: send the customer the tracking details.
  if (order.trackingNumber !== trackingNumber) after(() => notifyOrder(id, "shipped"));
  revalidatePath(`/admin/orders/${id}`);
  return { ok: "Shipment saved. The customer can now track it." };
}

export async function addShipmentEvent(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const admin = await requirePermission("orders");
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
  const admin = await requirePermission("orders");
  const id = String(fd.get("id") || "");
  const ev = await prisma.shipmentEvent.delete({ where: { id } }).catch(() => null);
  if (ev) {
    await audit("order.tracking.deleted", { userId: admin.id, detail: `${ev.orderId} ${ev.status}` });
    revalidatePath(`/admin/orders/${ev.orderId}`);
  }
}

// ---------------- Returns & refunds ----------------

export async function updateReturn(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const admin = await requirePermission("returns");
  const parsed = returnUpdateSchema.safeParse({ ...formToObject(fd), restock: fd.get("restock") === "on" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, status, refundAmount, refundRef, adminNote, restock } = parsed.data;

  const rr = await prisma.returnRequest.findUnique({ where: { id }, include: { order: { include: { items: true } } } });
  if (!rr) return { error: "Request not found." };
  // Only forward moves (see nextReturnStatuses); a finished request can still get a note or reference.
  if (status !== rr.status && !nextReturnStatuses(rr.type, rr.status).includes(status)) {
    return { error: `A ${rr.status.toLowerCase()} request can't be changed to ${status.toLowerCase()}.` };
  }
  if (refundAmount !== undefined && refundAmount > rr.order.total) return { error: `Refund can't be more than the order total (₹${rr.order.total}).` };
  const amount = refundAmount ?? rr.refundAmount ?? 0;
  if (status === "REFUNDED" && rr.status !== "REFUNDED") {
    if (amount <= 0) return { error: "Enter the refund amount." };
    // Money can only go back if it was received.
    if (!["PAID", "PARTLY_REFUNDED"].includes(rr.order.paymentStatus)) {
      return { error: "This order isn't marked as paid, so there's nothing to refund. If the customer did pay (e.g. cash on delivery), set the order's payment to Paid first." };
    }
  }
  if (rr.status === "REFUNDED" && refundAmount !== undefined && refundAmount !== rr.refundAmount) {
    return { error: "This refund is already done; its amount can't be changed." };
  }

  await prisma.$transaction(async (tx) => {
    let restocked = rr.restocked;
    // Put items back on the shelf once, when the piece is back with us.
    // (Cancellations were restocked when the order was cancelled.)
    if (restock && rr.type === "RETURN" && !rr.restocked && ["RECEIVED", "REFUNDED"].includes(status)) {
      for (const i of rr.order.items) {
        if (i.productId) await returnStock(tx, i.productId, i.quantity);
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
    // Full or part refund of what was paid.
    if (status === "REFUNDED") await tx.order.update({ where: { id: rr.orderId }, data: { paymentStatus: amount >= rr.order.total ? "REFUNDED" : "PARTLY_REFUNDED" } });
  });

  await audit("return.updated", { userId: admin.id, detail: `${rr.order.orderNumber} → ${status}${refundAmount ? ` ₹${refundAmount}` : ""}` });
  const REVENT: Record<string, ReturnEvent> = { APPROVED: "ret_approved", RECEIVED: "ret_received", REJECTED: "ret_rejected", REFUNDED: "ret_refunded" };
  if (rr.status !== status && REVENT[status]) after(() => notifyReturn(id, REVENT[status]));
  revalidatePath("/admin/returns");
  revalidatePath(`/admin/orders/${rr.orderId}`);
  return { ok: "Return updated." };
}

// ---------------- Email & SMS ----------------

export async function sendTestMessage(_: AdminFormState, _fd: FormData): Promise<AdminFormState> {
  const admin = await requirePermission("messages");
  const { sendTestMessages } = await import("@/lib/notify");
  const r = await sendTestMessages();
  await audit("messages.test", { userId: admin.id, detail: `email=${r.email} sms=${r.sms}` });
  revalidatePath("/admin/messages");
  if (!r.emailTo && !r.smsTo) return { error: "Set ADMIN_NOTIFY_EMAIL (or ADMIN_EMAIL) and/or ADMIN_NOTIFY_PHONE in .env first." };
  const parts = [
    r.emailTo ? (r.email ? `Test email sent to ${r.emailTo}.` : `Email to ${r.emailTo} was not sent (see the log below).`) : null,
    r.smsTo ? (r.sms ? `Test SMS sent to ${r.smsTo}.` : `SMS to ${r.smsTo} was not sent (see the log below).`) : null,
  ].filter(Boolean);
  return r.email || r.sms ? { ok: parts.join(" ") } : { error: parts.join(" ") };
}
