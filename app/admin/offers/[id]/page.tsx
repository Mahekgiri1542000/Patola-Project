import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { OfferForm } from "@/components/admin/OfferForm";

export const metadata = { title: "Edit offer" };

export default async function EditOffer({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("coupons");
  const { id } = await params;
  const [offer, categories, products] = await Promise.all([
    prisma.offer.findUnique({ where: { id } }),
    prisma.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    prisma.product.findMany({ where: { type: { not: "GROUPED" } }, orderBy: { name: "asc" }, select: { id: true, name: true, sku: true } }),
  ]);
  if (!offer) notFound();
  return (
    <div className="space-y-6">
      <Link href="/admin/offers" className="text-sm text-muted hover:text-maroon">← Offers</Link>
      <h1 className="text-4xl text-maroon">Edit offer</h1>
      <OfferForm
        categories={categories}
        products={products}
        offer={{ ...offer, startsAt: offer.startsAt?.toISOString() ?? null, endsAt: offer.endsAt?.toISOString() ?? null }}
      />
    </div>
  );
}
