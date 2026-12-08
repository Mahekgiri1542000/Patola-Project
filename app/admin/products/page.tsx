import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { formatINR, parseImages } from "@/lib/format";
import { ProductImage } from "@/components/PatolaArt";
import { DeleteProductButton } from "@/components/admin/DeleteProductButton";
import { quickStock } from "../actions";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Products" };

type SP = { q?: string; category?: string; stock?: string; saved?: string };

export default async function AdminProducts({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("products");
  const sp = await searchParams;
  const where: Prisma.ProductWhereInput = {
    ...(sp.q && { OR: [{ name: { contains: sp.q } }, { sku: { contains: sp.q } }] }),
    ...(sp.category && { categoryId: sp.category }),
    ...(sp.stock === "low" && { stock: { lte: 3 } }),
  };
  const [products, categories] = await Promise.all([
    prisma.product.findMany({ where, orderBy: { updatedAt: "desc" }, include: { category: true, _count: { select: { orderItems: true } } } }),
    prisma.category.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl text-maroon">Products</h1>
          <p className="text-sm text-muted">{products.length} shown</p>
        </div>
        <Link href="/admin/products/new" className="btn btn-primary btn-sm">+ Add product</Link>
      </div>
      {sp.saved && <p className="alert-ok">Product saved.</p>}

      <form className="flex flex-wrap gap-3">
        <input name="q" defaultValue={sp.q} placeholder="Search name or SKU" className="input max-w-xs" />
        <select name="category" defaultValue={sp.category ?? ""} className="input max-w-xs">
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select name="stock" defaultValue={sp.stock ?? ""} className="input max-w-[180px]">
          <option value="">Any stock</option>
          <option value="low">Low stock (≤3)</option>
        </select>
        <button className="btn btn-outline btn-sm">Filter</button>
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-sand/50 text-left text-xs tracking-wider text-muted uppercase">
            <tr><th className="p-3">Product</th><th className="p-3">Category</th><th className="p-3 text-right">Price</th><th className="p-3">Stock</th><th className="p-3">Status</th><th className="p-3 text-right">Actions</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {products.map((p) => (
              <tr key={p.id} className="align-middle">
                <td className="p-3">
                  <div className="flex items-center gap-3">
                    <div className="h-14 w-11 shrink-0 overflow-hidden rounded bg-sand"><ProductImage src={parseImages(p.images)[0]} name={p.name} seed={p.slug} className="h-full w-full" /></div>
                    <div>
                      <Link href={`/admin/products/${p.id}`} className="font-medium hover:text-maroon">{p.name}</Link>
                      <p className="text-xs text-muted">
                        {parseImages(p.images).length < 3 && p.type !== "GROUPED" && <span className="mr-1 rounded bg-marigold-soft px-1.5 py-0.5 text-[10px] font-semibold text-[#7a5300] uppercase" title="Add a full drape, a weave close-up and the pallu">{parseImages(p.images).length}/3 photos</span>}
                        {p.type !== "SIMPLE" && <span className="mr-1 rounded bg-teal-soft px-1.5 py-0.5 text-[10px] font-semibold text-teal uppercase">{p.type === "BUNDLE" ? "Bundle" : "Group"}</span>}
                        {p.sku} · {p._count.orderItems} orders
                      </p>
                    </div>
                  </div>
                </td>
                <td className="p-3">{p.category.name}</td>
                <td className="p-3 text-right tabular-nums">{p.type === "GROUPED" && "from "}{formatINR(p.price)}</td>
                <td className="p-3">
                  {p.type !== "SIMPLE" ? (
                    <span className="tabular-nums" title="Worked out from its products">{p.stock} <span className="text-xs text-muted">{p.type === "BUNDLE" ? "sets" : "in total"}</span></span>
                  ) : (
                  <form action={quickStock} className="flex items-center gap-1">
                    <input type="hidden" name="id" value={p.id} />
                    <input name="stock" type="number" min={0} defaultValue={p.stock} aria-label={`Stock for ${p.name}`} className={`w-16 rounded border px-2 py-1 ${p.stock <= 3 ? "border-[#e0a526] bg-marigold-soft" : "border-line"}`} />
                    <button className="text-xs text-teal underline">Set</button>
                  </form>
                  )}
                </td>
                <td className="p-3">
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${p.active ? "bg-teal-soft text-teal" : "bg-sand text-muted"}`}>{p.active ? "Live" : "Hidden"}</span>
                  {p.featured && <span className="ml-1 rounded-full bg-marigold-soft px-2.5 py-0.5 text-[11px] font-semibold text-[#7a5300]">Featured</span>}
                </td>
                <td className="p-3 text-right whitespace-nowrap">
                  <Link href={`/admin/products/${p.id}`} className="mr-3 text-maroon underline">Edit</Link>
                  <DeleteProductButton id={p.id} name={p.name} hasOrders={p._count.orderItems > 0} />
                </td>
              </tr>
            ))}
            {products.length === 0 && <tr><td colSpan={6} className="p-10 text-center text-muted">No products found.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
