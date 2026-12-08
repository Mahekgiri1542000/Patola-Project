import Link from "next/link";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getT, localizeCategories, localizeProducts } from "@/lib/prefs";
import { parseImages } from "@/lib/format";
import { HeaderShell } from "./HeaderShell";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`group inline-flex items-center gap-2.5 ${className}`} aria-label="GUJ Patolas home">
      <svg width="22" height="22" viewBox="0 0 30 30" aria-hidden className="transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:rotate-90">
        <path d="M15 1 29 15 15 29 1 15Z" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <path d="M15 7.5 22.5 15 15 22.5 7.5 15Z" fill="var(--color-marigold)" />
        <path d="M15 12.5 17.5 15 15 17.5 12.5 15Z" fill="currentColor" />
      </svg>
      <span className="font-display whitespace-nowrap text-[26px] leading-none tracking-[-0.02em]">
        GUJ <span className="italic">Patolas</span>
      </span>
    </Link>
  );
}

export async function Header() {
  const [user, categories, weaves] = await Promise.all([
    getCurrentUser(),
    prisma.category.findMany({
      orderBy: { sortOrder: "asc" },
      select: {
        name: true,
        slug: true,
        id: true,
        description: true,
        products: {
          where: { active: true },
          orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
          take: 2,
          select: { id: true, name: true, slug: true, price: true, images: true },
        },
      },
    }),
    prisma.product.groupBy({ by: ["categoryId", "weave"], where: { active: true, weave: { not: null } } }),
  ]);

  const t = await getT();
  const localized = await localizeCategories(categories);
  const menu = await Promise.all(localized.map(async (c, i) => ({ ...c, products: await localizeProducts(c.products), own: c.name !== categories[i].name })));

  return (
    <HeaderShell
      categories={menu.map((c) => ({
        name: c.own ? c.name : t(`cat.${c.slug}`, c.name),
        description: c.own ? c.description ?? "" : t(`catd.${c.slug}`, c.description ?? ""),
        slug: c.slug,
        weaves: weaves.filter((w) => w.categoryId === c.id && w.weave).map((w) => w.weave!),
        featured: c.products.map((p) => ({ name: p.name, slug: p.slug, price: p.price, image: parseImages(p.images)[0] })),
      }))}
      user={user ? { firstName: user.name.split(" ")[0], isAdmin: user.role === "ADMIN" } : null}
      logo={<Logo />}
    />
  );
}
