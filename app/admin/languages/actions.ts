"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { EN, LANG_CODE } from "@/lib/i18n";
import { CONTENT_FIELDS, invalidateI18n } from "@/lib/i18n/server";

export type LangFormState = { error?: string; ok?: string } | undefined;

function refresh() {
  invalidateI18n();
  revalidatePath("/", "layout");
}

const languageSchema = z.object({
  code: z.string().trim().regex(LANG_CODE, "Use a language code like mr, ta, fr or pt-BR."),
  name: z.string().trim().min(2, "Enter the language's English name.").max(40),
  native: z.string().trim().min(1, "Enter the language's own name, as its speakers write it.").max(40),
  dir: z.enum(["ltr", "rtl"]),
  latin: z.boolean(),
});

export async function createLanguage(_: LangFormState, fd: FormData): Promise<LangFormState> {
  const admin = await requirePermission("languages");
  const parsed = languageSchema.safeParse({
    code: fd.get("code"),
    name: fd.get("name"),
    native: fd.get("native"),
    dir: fd.get("dir"),
    latin: fd.get("latin") === "latin",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (await prisma.language.findUnique({ where: { code: d.code } })) return { error: `A language with code “${d.code}” already exists.` };

  const max = await prisma.language.aggregate({ _max: { sortOrder: true } });
  await prisma.language.create({ data: { ...d, enabled: false, sortOrder: (max._max.sortOrder ?? 0) + 1 } });
  await audit("language.created", { userId: admin.id, detail: d.code });
  refresh();
  redirect(`/admin/languages/${d.code}`);
}

export async function updateLanguage(code: string, patch: { enabled?: boolean; name?: string; native?: string; dir?: "ltr" | "rtl"; latin?: boolean; sortOrder?: number }) {
  const admin = await requirePermission("languages");
  const lang = await prisma.language.findUnique({ where: { code } });
  if (!lang) return { error: "Language not found." };
  if (code === "en" && patch.enabled === false) return { error: "English is the base language and can't be turned off." };
  const data = languageSchema.partial().extend({ enabled: z.boolean().optional(), sortOrder: z.number().int().min(0).max(999).optional() }).omit({ code: true }).safeParse(patch);
  if (!data.success) return { error: data.error.issues[0].message };
  await prisma.language.update({ where: { code }, data: data.data });
  await audit("language.updated", { userId: admin.id, detail: `${code} ${JSON.stringify(data.data)}` });
  refresh();
  return { ok: "Saved." };
}

export async function deleteLanguage(code: string) {
  const admin = await requirePermission("languages");
  if (code === "en") return { error: "English is the base language and can't be deleted." };
  await prisma.$transaction([
    prisma.contentTranslation.deleteMany({ where: { lang: code } }),
    prisma.language.delete({ where: { code } }), // translations cascade
  ]);
  await audit("language.deleted", { userId: admin.id, detail: code });
  refresh();
  redirect("/admin/languages");
}

const MAX_VALUE = 5000;

/** Save interface strings. An empty value removes the override (falls back to built-in, then English). */
export async function saveTranslations(code: string, entries: Record<string, string>) {
  const admin = await requirePermission("languages");
  if (!(await prisma.language.findUnique({ where: { code } }))) return { error: "Language not found." };

  const valid = Object.entries(entries).filter(([k, v]) => k in EN && typeof v === "string" && v.length <= MAX_VALUE);
  if (valid.length === 0) return { ok: "Nothing to save." };

  // Placeholders like {name} must survive translation, or the page would show a broken sentence.
  for (const [k, v] of valid) {
    if (!v.trim()) continue;
    const need = EN[k].match(/\{\w+\}/g) ?? [];
    const missing = need.filter((p) => !v.includes(p));
    if (missing.length) return { error: `“${k}” must keep ${missing.join(", ")} somewhere in the translation.` };
  }

  await prisma.$transaction(
    valid.map(([key, value]) =>
      value.trim()
        ? prisma.translation.upsert({ where: { lang_key: { lang: code, key } }, create: { lang: code, key, value }, update: { value } })
        : prisma.translation.deleteMany({ where: { lang: code, key } }),
    ),
  );
  await audit("language.strings", { userId: admin.id, detail: `${code}: ${valid.length} strings` });
  refresh();
  return { ok: `Saved ${valid.length} string${valid.length === 1 ? "" : "s"}.` };
}

const contentRow = z
  .object({
    entity: z.enum(["product", "category", "coupon"]),
    entityId: z.string().min(1).max(40),
    field: z.enum(["name", "description", "fabric", "color"]),
    value: z.string().max(MAX_VALUE),
  })
  .refine((r) => (CONTENT_FIELDS[r.entity] as readonly string[]).includes(r.field), "That field can't be translated.");

/** Save translated product, category and coupon text. Empty value removes the translation. */
export async function saveContent(code: string, rows: unknown[]) {
  const admin = await requirePermission("languages");
  if (code === "en") return { error: "English content is edited on the Products and Categories pages." };
  if (!(await prisma.language.findUnique({ where: { code } }))) return { error: "Language not found." };
  const parsed = z.array(contentRow).max(2000).safeParse(rows);
  if (!parsed.success) return { error: "Some values were invalid." };
  if (parsed.data.length === 0) return { ok: "Nothing to save." };

  await prisma.$transaction(
    parsed.data.map((r) => {
      const where = { lang_entity_entityId_field: { lang: code, entity: r.entity, entityId: r.entityId, field: r.field } };
      return r.value.trim()
        ? prisma.contentTranslation.upsert({ where, create: { lang: code, ...r }, update: { value: r.value } })
        : prisma.contentTranslation.deleteMany({ where: { lang: code, entity: r.entity, entityId: r.entityId, field: r.field } });
    }),
  );
  await audit("language.content", { userId: admin.id, detail: `${code}: ${parsed.data.length} fields` });
  refresh();
  return { ok: `Saved ${parsed.data.length} field${parsed.data.length === 1 ? "" : "s"}.` };
}
