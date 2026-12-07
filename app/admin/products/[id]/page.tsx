import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { parseImages } from "@/lib/format";
import { ProductForm } from "@/components/admin/ProductForm";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Edit product" };

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("products");
  const { id } = await params;
  const [product, categories] = await Promise.all([
    prisma.product.findUnique({ where: { id } }),
    prisma.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
  ]);
  if (!product) notFound();

  return (
    <div className="space-y-6">
      <Link href="/admin/products" className="text-sm text-muted hover:text-maroon">← Products</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl text-maroon">Edit product</h1>
        {product.active && <Link href={`/product/${product.slug}`} className="text-sm text-teal underline">View in store ↗</Link>}
      </div>
      <ProductForm categories={categories} product={{ ...product, images: parseImages(product.images) }} />
    </div>
  );
}
