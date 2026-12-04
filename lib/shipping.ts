import "server-only";
import { after } from "next/server";
import { prisma } from "./db";
import { notifyOrder, type OrderEvent } from "./notify";

type EventInput = { status: string; location?: string | null; note?: string | null; occurredAt: Date; source: "ADMIN" | "WEBHOOK" };

/** Adds a tracking event and moves the order forward (shipped / delivered) to match. */
export async function recordShipmentEvent(orderId: string, e: EventInput) {
  let tell: OrderEvent | null = null; // what to tell the customer, decided inside the transaction
  const ev = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    if (e.status === "OUT_FOR_DELIVERY" && order.status !== "DELIVERED") tell = "out";
    const ev = await tx.shipmentEvent.create({
      data: { orderId, status: e.status, location: e.location || null, note: e.note || null, occurredAt: e.occurredAt, source: e.source },
    });
    if (e.status === "DELIVERED" && order.status !== "DELIVERED") {
      await tx.order.update({
        where: { id: orderId },
        // Cash on delivery is collected by the courier at the door.
        data: { status: "DELIVERED", deliveredAt: e.occurredAt, paymentStatus: order.paymentMethod === "COD" ? "PAID" : undefined },
      });
      tell = "delivered";
    } else if (["SHIPPED", "IN_TRANSIT", "OUT_FOR_DELIVERY"].includes(e.status) && ["PENDING", "CONFIRMED"].includes(order.status)) {
      await tx.order.update({ where: { id: orderId }, data: { status: "SHIPPED", shippedAt: order.shippedAt ?? e.occurredAt } });
      tell = "shipped";
    }
    return ev;
  });
  const event = tell as OrderEvent | null;
  if (event) after(() => notifyOrder(orderId, event));
  return ev;
}
