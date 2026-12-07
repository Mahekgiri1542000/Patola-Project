import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { builtinDict, EN, KEY_GROUP } from "@/lib/i18n";
import { getAllLanguages } from "@/lib/i18n/server";
import { LanguageSettings, LanguageToggle } from "../LanguageForms";
import { ContentEditor, StringEditor } from "./Editors";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Translate" };

export default async function TranslatePage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ tab?: string }> }) {
  await requirePermission("languages");
  const { code } = await params;
  const { tab } = await searchParams;
  const lang = (await getAllLanguages()).find((l) => l.code === code);
  if (!lang) notFound();
  const content = tab === "content" && code !== "en";

  const tabLink = (active: boolean) =>
    `border-b-2 px-1 pb-3 text-sm transition-colors ${active ? "border-maroon text-maroon" : "border-transparent text-muted hover:text-ink"}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/admin/languages" className="text-xs text-muted hover:text-maroon">← All languages</Link>
          <h1 className="mt-2 text-4xl text-maroon">
            <span lang={code} dir={lang.dir}>{lang.native}</span> <span className="text-2xl text-muted">{lang.name} · {code}</span>
          </h1>
        </div>
        <div className="flex items-center gap-3 text-sm">
          Visible in store <LanguageToggle code={code} enabled={lang.enabled} locked={code === "en"} />
        </div>
      </div>

      <LanguageSettings code={code} name={lang.name} native={lang.native} dir={lang.dir} latin={lang.latin} />

      <nav className="flex gap-6 border-b border-line">
        <Link href={`/admin/languages/${code}`} className={tabLink(!content)}>Interface text</Link>
        {code !== "en" && <Link href={`/admin/languages/${code}?tab=content`} className={tabLink(content)}>Products & categories</Link>}
      </nav>

      {content ? <Content code={code} dir={lang.dir} /> : <Strings code={code} dir={lang.dir} />}
    </div>
  );
}

async function Strings({ code, dir }: { code: string; dir: "ltr" | "rtl" }) {
  const saved = await prisma.translation.findMany({ where: { lang: code } });
  const db = Object.fromEntries(saved.map((s) => [s.key, s.value]));
  const builtin = builtinDict(code);
  const rows = Object.keys(EN).map((key) => ({
    key,
    group: KEY_GROUP[key],
    en: EN[key],
    builtin: code === "en" ? EN[key] : builtin[key] ?? "",
    saved: db[key] ?? null,
  }));
  return <StringEditor code={code} dir={dir} rows={rows} isBase={code === "en"} />;
}

async function Content({ code, dir }: { code: string; dir: "ltr" | "rtl" }) {
  const [products, categories, coupons, saved] = await Promise.all([
    prisma.product.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, description: true, fabric: true, color: true, active: true } }),
    prisma.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, description: true } }),
    prisma.coupon.findMany({ where: { description: { not: null } }, orderBy: { createdAt: "desc" }, select: { id: true, code: true, description: true } }),
    prisma.contentTranslation.findMany({ where: { lang: code } }),
  ]);
  const value = (entity: string, id: string, field: string) => saved.find((s) => s.entity === entity && s.entityId === id && s.field === field)?.value ?? "";
  const item = (entity: "product" | "category" | "coupon", id: string, title: string, note: string, en: Record<string, string | null>) => ({
    entity,
    id,
    title,
    note,
    fields: Object.entries(en)
      .filter(([, v]) => v)
      .map(([field, v]) => ({ field, en: v!, value: value(entity, id, field) })),
  });
  const items = [
    ...categories.map((c) => item("category", c.id, c.name, "Category", { name: c.name, description: c.description })),
    ...products.map((p) => item("product", p.id, p.name, p.active ? "Product" : "Product · hidden", { name: p.name, description: p.description, fabric: p.fabric, color: p.color })),
    ...coupons.map((c) => item("coupon", c.id, c.code, "Coupon description", { description: c.description })),
  ];
  return <ContentEditor code={code} dir={dir} items={items} />;
}
