import Link from "next/link";
import { prisma } from "@/lib/db";
import { CouponForm } from "@/components/admin/CouponForm";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "New coupon" };

export default async function NewCoupon() {
  await requirePermission("coupons");
  const categories = await prisma.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } });
  return (
    <div className="space-y-6">
      <Link href="/admin/coupons" className="text-sm text-muted hover:text-maroon">← Coupons</Link>
      <h1 className="text-4xl text-maroon">New coupon</h1>
      <CouponForm categories={categories} />
    </div>
  );
}
