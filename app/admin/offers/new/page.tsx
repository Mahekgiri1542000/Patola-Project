import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { OfferForm } from "@/components/admin/OfferForm";

export const metadata = { title: "New offer" };

export default async function NewOffer() {
  await requirePermission("coupons");
  const [categories, products] = await Promise.all([
    prisma.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    prisma.product.findMany({ where: { type: { not: "GROUPED" } }, orderBy: { name: "asc" }, select: { id: true, name: true, sku: true } }),
  ]);
  return (
    <div className="space-y-6">
      <Link href="/admin/offers" className="text-sm text-muted hover:text-maroon">← Offers</Link>
      <h1 className="text-4xl text-maroon">New offer</h1>
      <OfferForm categories={categories} products={products} />
    </div>
  );
}
