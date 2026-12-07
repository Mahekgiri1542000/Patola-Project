import Link from "next/link";
import { prisma } from "@/lib/db";
import { ProductForm } from "@/components/admin/ProductForm";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "New product" };

export default async function NewProduct() {
  await requirePermission("products");
  const [categories, choices] = await Promise.all([
    prisma.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    // Single products that can go in a bundle or group.
    prisma.product.findMany({ where: { type: "SIMPLE" }, orderBy: { name: "asc" }, select: { id: true, name: true, sku: true, price: true, stock: true, active: true } }),
  ]);
  return (
    <div className="space-y-6">
      <Link href="/admin/products" className="text-sm text-muted hover:text-maroon">← Products</Link>
      <h1 className="text-4xl text-maroon">New product</h1>
      {categories.length === 0 ? (
        <p className="alert-error">Create a category first. <Link href="/admin/categories" className="underline">Go to categories</Link></p>
      ) : (
        <ProductForm categories={categories} choices={choices} />
      )}
    </div>
  );
}
