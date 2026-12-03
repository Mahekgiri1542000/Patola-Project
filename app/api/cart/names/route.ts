import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { localizeProducts } from "@/lib/prefs";

export const dynamic = "force-dynamic";

// GET /api/cart/names?ids=a,b → { a: "name in the visitor's language", … }
// The bag is stored in the browser with names from when items were added; this refreshes them after a language switch.
export async function GET(req: Request) {
  const ids = (new URL(req.url).searchParams.get("ids") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^[a-z0-9]{10,40}$/i.test(s))
    .slice(0, 50);
  if (!ids.length) return NextResponse.json({});
  const rows = await localizeProducts(await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }));
  return NextResponse.json(Object.fromEntries(rows.map((r) => [r.id, r.name])), { headers: { "Cache-Control": "no-store" } });
}
