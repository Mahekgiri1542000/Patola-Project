import Link from "next/link";
import { prisma } from "@/lib/db";
import { builtinDict, EN } from "@/lib/i18n";
import { getAllLanguages } from "@/lib/i18n/server";
import { LanguageToggle, NewLanguageForm } from "./LanguageForms";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Languages" };

export default async function AdminLanguages() {
  await requirePermission("languages");
  const [languages, counts, content, products, categories] = await Promise.all([
    getAllLanguages(),
    prisma.translation.groupBy({ by: ["lang"], _count: true }),
    prisma.contentTranslation.groupBy({ by: ["lang"], where: { field: "name" }, _count: true }),
    prisma.product.count(),
    prisma.category.count(),
  ]);
  const total = Object.keys(EN).length;
  const dbKeys = await prisma.translation.findMany({ select: { lang: true, key: true } });

  const progress = (code: string) => {
    if (code === "en") return 100;
    const have = new Set([...Object.keys(builtinDict(code)), ...dbKeys.filter((k) => k.lang === code).map((k) => k.key)]);
    return Math.round((Object.keys(EN).filter((k) => have.has(k)).length / total) * 100);
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-4xl text-maroon">Languages</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Visitors pick a language from the button at the bottom-left of the store. Anything not yet translated shows in English.
          New languages start switched off, so you can translate before customers see them.
        </p>
      </div>

      <div className="overflow-x-auto border border-line bg-paper">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-line text-left text-[11px] tracking-[0.12em] text-muted uppercase">
            <tr>
              <th className="px-4 py-3 font-normal">Language</th>
              <th className="px-4 py-3 font-normal">Code</th>
              <th className="px-4 py-3 font-normal">Interface text</th>
              <th className="px-4 py-3 font-normal">Products & categories</th>
              <th className="px-4 py-3 font-normal">Visible in store</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {languages.map((l) => {
              const pct = progress(l.code);
              const named = content.find((c) => c.lang === l.code)?._count ?? 0;
              return (
                <tr key={l.code}>
                  <td className="px-4 py-3">
                    <span className="font-medium" lang={l.code} dir={l.dir}>{l.native}</span>
                    <span className="ml-2 text-muted">{l.name}</span>
                    {l.dir === "rtl" && <span className="ml-2 bg-sand px-1.5 py-0.5 text-[10px] uppercase">RTL</span>}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{l.code}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="h-1.5 w-28 overflow-hidden bg-line">
                        <span className={`block h-full ${pct === 100 ? "bg-teal" : "bg-maroon"}`} style={{ width: `${pct}%` }} />
                      </span>
                      <span className="text-xs text-muted">{pct}%{l.code !== "en" && (counts.find((c) => c.lang === l.code)?._count ?? 0) > 0 && ` · ${counts.find((c) => c.lang === l.code)!._count} edited`}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted">
                    {l.code === "en" ? "Original" : `${named} of ${products + categories} names`}
                  </td>
                  <td className="px-4 py-3">
                    <LanguageToggle code={l.code} enabled={l.enabled} locked={l.code === "en"} />
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <Link href={`/admin/languages/${l.code}`} className="btn btn-outline btn-sm">{l.code === "en" ? "Edit wording" : "Translate"}</Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <NewLanguageForm />
    </div>
  );
}
