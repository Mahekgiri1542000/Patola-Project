import "server-only";
import { prisma } from "./db";

type EventInput = { status: string; location?: string | null; note?: string | null; occurredAt: Date; source: "ADMIN" | "WEBHOOK" };

/** Adds a tracking event and moves the order forward (shipped / delivered) to match. */
export async function recordShipmentEvent(orderId: string, e: EventInput) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    const ev = await tx.shipmentEvent.create({
      data: { orderId, status: e.status, location: e.location || null, note: e.note || null, occurredAt: e.occurredAt, source: e.source },
    });
    if (e.status === "DELIVERED" && order.status !== "DELIVERED") {
      await tx.order.update({
        where: { id: orderId },
        // Cash on delivery is collected by the courier at the door.
        data: { status: "DELIVERED", deliveredAt: e.occurredAt, paymentStatus: order.paymentMethod === "COD" ? "PAID" : undefined },
      });
    } else if (["SHIPPED", "IN_TRANSIT", "OUT_FOR_DELIVERY"].includes(e.status) && ["PENDING", "CONFIRMED"].includes(order.status)) {
      await tx.order.update({ where: { id: orderId }, data: { status: "SHIPPED", shippedAt: order.shippedAt ?? e.occurredAt } });
    }
    return ev;
  });
}
