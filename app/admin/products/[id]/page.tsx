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
  const [product, categories, choices] = await Promise.all([
    prisma.product.findUnique({ where: { id }, include: { components: { orderBy: { sortOrder: "asc" } }, partOf: { include: { parent: { select: { id: true, name: true } } } } } }),
    prisma.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    prisma.product.findMany({ where: { type: "SIMPLE", NOT: { id } }, orderBy: { name: "asc" }, select: { id: true, name: true, sku: true, price: true, stock: true, active: true } }),
  ]);
  if (!product) notFound();

  return (
    <div className="space-y-6">
      <Link href="/admin/products" className="text-sm text-muted hover:text-maroon">← Products</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl text-maroon">Edit product</h1>
        {product.active && <Link href={`/product/${product.slug}`} className="text-sm text-teal underline">View in store ↗</Link>}
      </div>
      {product.partOf.length > 0 && (
        <p className="text-sm text-muted">
          Part of:{" "}
          {product.partOf.map((l, i) => (
            <span key={l.id}>{i > 0 && ", "}<Link href={`/admin/products/${l.parent.id}`} className="text-teal underline">{l.parent.name}</Link></span>
          ))}
          . Its stock and price there update automatically.
        </p>
      )}
      <ProductForm
        categories={categories}
        choices={choices}
        partOfSomething={product.partOf.length > 0}
        product={{ ...product, images: parseImages(product.images), components: product.components.map((c) => ({ productId: c.childId, quantity: c.quantity })) }}
      />
    </div>
  );
}
