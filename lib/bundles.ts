import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";

/*
  Bundles and grouped products.

  BUNDLE   sold as one item at its own price; it has no stock of its own. Buying one takes its parts
           from stock (each part × its quantity), and its stock shown in the shop is how many complete
           bundles the parts allow.
  GROUPED  a page that lists several products, each bought separately. It can't go in the bag itself;
           its price is shown as "from" the cheapest product and its stock is theirs added up.

  Whenever a part's stock or price changes, call syncParents so the bundles and groups using it stay right.
*/

type Db = PrismaClient | Prisma.TransactionClient;

export class OutOfStock extends Error {
  constructor(public product: { name: string; stock: number }) {
    super("out of stock");
  }
}

/** Takes stock for `qty` of a product (a bundle takes its parts). Conditional, so two orders can't oversell. */
export async function takeStock(tx: Prisma.TransactionClient, p: { id: string; name: string; type: string }, qty: number) {
  if (p.type !== "BUNDLE") {
    const res = await tx.product.updateMany({ where: { id: p.id, stock: { gte: qty } }, data: { stock: { decrement: qty } } });
    if (res.count === 0) throw new OutOfStock({ name: p.name, stock: (await tx.product.findUnique({ where: { id: p.id } }))?.stock ?? 0 });
  } else {
    const links = await tx.productLink.findMany({ where: { parentId: p.id }, include: { child: { select: { id: true, name: true, active: true } } } });
    if (!links.length) throw new OutOfStock({ name: p.name, stock: 0 });
    for (const l of links) {
      const need = qty * l.quantity;
      const res = await tx.product.updateMany({ where: { id: l.childId, active: true, stock: { gte: need } }, data: { stock: { decrement: need } } });
      if (res.count === 0) throw new OutOfStock({ name: p.name, stock: await bundleStock(tx, p.id) });
    }
    // The parts changed too: refresh every bundle and group that uses them.
    await syncParents(tx, [p.id, ...links.map((l) => l.childId)]);
    return;
  }
  await syncParents(tx, [p.id]);
}

/** Puts stock back (cancellations, returns). A bundle puts back its parts. */
export async function returnStock(tx: Prisma.TransactionClient, productId: string, qty: number) {
  const p = await tx.product.findUnique({ where: { id: productId }, select: { type: true } });
  if (!p) return;
  if (p.type === "BUNDLE") {
    const links = await tx.productLink.findMany({ where: { parentId: productId } });
    for (const l of links) await tx.product.update({ where: { id: l.childId }, data: { stock: { increment: qty * l.quantity } } });
    await syncParents(tx, [productId, ...links.map((l) => l.childId)]);
    return;
  } else {
    await tx.product.update({ where: { id: productId }, data: { stock: { increment: qty } } });
  }
  await syncParents(tx, [productId]);
}

/** Complete bundles the parts allow (0 if any part is hidden or missing). */
async function bundleStock(db: Db, bundleId: string) {
  const links = await db.productLink.findMany({ where: { parentId: bundleId }, include: { child: { select: { stock: true, active: true } } } });
  if (!links.length) return 0;
  return Math.max(0, Math.min(...links.map((l) => (l.child.active ? Math.floor(l.child.stock / Math.max(1, l.quantity)) : 0))));
}

/**
  Recomputes the stock (and for groups the "from" price) of every bundle and group that uses these products,
  and of these products themselves if they are bundles or groups.
*/
export async function syncParents(db: Db, productIds: string[]) {
  if (!productIds.length) return;
  const links = await db.productLink.findMany({ where: { childId: { in: productIds } }, select: { parentId: true } });
  const ids = [...new Set([...links.map((l) => l.parentId), ...productIds])];
  const parents = await db.product.findMany({ where: { id: { in: ids }, type: { in: ["BUNDLE", "GROUPED"] } }, select: { id: true, type: true } });
  for (const p of parents) {
    if (p.type === "BUNDLE") {
      await db.product.update({ where: { id: p.id }, data: { stock: await bundleStock(db, p.id) } });
    } else {
      const kids = await db.productLink.findMany({ where: { parentId: p.id }, include: { child: { select: { stock: true, price: true, active: true } } } });
      const live = kids.filter((k) => k.child.active);
      await db.product.update({
        where: { id: p.id },
        data: { stock: live.reduce((n, k) => n + k.child.stock, 0), ...(live.length && { price: Math.min(...live.map((k) => k.child.price)) }) },
      });
    }
  }
}
