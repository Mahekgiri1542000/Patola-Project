import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getClientIp } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { getPrefs, getT } from "@/lib/prefs";

/* POST /api/newsletter { email } → adds the address to the footer newsletter list. Signing up twice is not an error. */
const Body = z.object({ email: z.string().trim().toLowerCase().email().max(200) });

export async function POST(req: Request) {
  const t = await getT();
  const ip = await getClientIp();
  if (!rateLimit(`news:${ip}`, 5, 10 * 60_000).ok) return NextResponse.json({ error: t("news.err") }, { status: 429 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: t("news.bad") }, { status: 400 });

  const { lang } = await getPrefs();
  await prisma.subscriber.upsert({ where: { email: parsed.data.email }, update: {}, create: { email: parsed.data.email, lang } });
  return NextResponse.json({ ok: true, message: t("news.ok") });
}
