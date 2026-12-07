import { prisma } from "@/lib/db";
import { CategoryRow, NewCategoryForm } from "@/components/admin/CategoryForms";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Categories" };

export default async function AdminCategories() {
  await requirePermission("categories");
  const categories = await prisma.category.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { products: true } } } });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl text-maroon">Categories</h1>
        <p className="text-sm text-muted">Categories appear in the store menu in the order set here.</p>
      </div>
      <NewCategoryForm />
      <div className="space-y-3">
        {categories.map((c) => (
          <CategoryRow key={c.id} c={{ id: c.id, name: c.name, slug: c.slug, description: c.description, sortOrder: c.sortOrder, count: c._count.products }} />
        ))}
      </div>
    </div>
  );
}
