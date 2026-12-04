"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { RETURN_WINDOW_DAYS, returnDeadline } from "@/lib/format";
import { returnRequestSchema } from "@/lib/validators";
import { getT } from "@/lib/prefs";
import { after } from "next/server";
import { notifyOrder, notifyReturn } from "@/lib/notify";

export type ReturnState = { error?: string; ok?: string } | undefined;

export async function requestReturn(_: ReturnState, fd: FormData): Promise<ReturnState> {
  const user = await requireUser();
  const t = await getT();
  if (!rateLimit(`return:${user.id}`, 5, 60 * 60_000).ok) return { error: t("returns.err.rate") };
  const parsed = returnRequestSchema.safeParse({
    orderId: fd.get("orderId"),
    type: fd.get("type"),
    reason: fd.get("reason"),
    details: String(fd.get("details") || "").trim() || undefined,
  });
  if (!parsed.success) {
    const field = parsed.error.issues[0].path[0];
    return { error: t(field === "reason" ? "returns.err.reason" : field === "details" ? "returns.err.details" : "returns.err.invalid") };
  }
  const { orderId, type, reason, details } = parsed.data;

  // Scoped to the signed-in customer.
  const order = await prisma.order.findFirst({ where: { id: orderId, userId: user.id }, include: { items: true, returns: true } });
  if (!order) return { error: t("returns.err.notFound") };
  if (order.returns.some((r) => r.status !== "REJECTED")) return { error: t("returns.err.exists") };

  if (type === "CANCEL") {
    if (!["PENDING", "CONFIRMED"].includes(order.status)) return { error: t("returns.err.shipped") };
    await prisma.$transaction(async (tx) => {
      // Status guard in the WHERE: an admin may have shipped it a moment ago.
      const res = await tx.order.updateMany({ where: { id: order.id, status: { in: ["PENDING", "CONFIRMED"] } }, data: { status: "CANCELLED" } });
      if (res.count === 0) throw new Error("not-cancellable");
      for (const i of order.items) {
        if (i.productId) await tx.product.update({ where: { id: i.productId }, data: { stock: { increment: i.quantity } } });
      }
      if (order.couponId) await tx.coupon.updateMany({ where: { id: order.couponId, usedCount: { gt: 0 } }, data: { usedCount: { decrement: 1 } } });
      // Only prepaid orders need money back.
      if (order.paymentStatus === "PAID") {
        await tx.returnRequest.create({ data: { orderId: order.id, type: "CANCEL", reason, details, status: "APPROVED", refundAmount: order.total } });
      }
    }).catch(() => null);
    const fresh = await prisma.order.findUnique({ where: { id: order.id } });
    if (fresh?.status !== "CANCELLED") return { error: t("returns.err.cantCancel") };
    await audit("order.cancelled.customer", { userId: user.id, detail: order.orderNumber });
    after(() => notifyOrder(order.id, "cancelled", { byCustomer: true }));
    revalidatePath(`/account/orders/${order.id}`);
    return { ok: t(order.paymentStatus === "PAID" ? "returns.ok.cancelledRefund" : "returns.ok.cancelled") };
  }

  const deadline = returnDeadline(order);
  if (!deadline) return { error: t("returns.err.notDelivered") };
  if (deadline < new Date()) return { error: t("returns.err.closed", { days: RETURN_WINDOW_DAYS }) };

  const rr = await prisma.returnRequest.create({ data: { orderId: order.id, type: "RETURN", reason, details } });
  after(() => notifyReturn(rr.id, "ret_requested"));
  await audit("return.requested", { userId: user.id, detail: `${order.orderNumber} · ${reason}` });
  revalidatePath(`/account/orders/${order.id}`);
  return { ok: t("returns.ok.requested") };
}
