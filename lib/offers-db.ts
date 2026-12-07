import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "./db";
import type { OfferRule } from "./offers";

type Db = PrismaClient | Prisma.TransactionClient;

/** Offers running right now (switched on and within their dates). */
export async function liveOffers(db: Db = prisma): Promise<(OfferRule & { showOnProduct: boolean })[]> {
  const now = new Date();
  return db.offer.findMany({
    where: {
      active: true,
      AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
    },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, type: true, buyQty: true, getQty: true, percent: true, amountOff: true, minSubtotal: true, categoryId: true, productId: true, showOnProduct: true },
  });
}
