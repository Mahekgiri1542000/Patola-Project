import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { formatINR } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { AccountHeader } from "@/components/store/AccountHeader";
import { OrderProgress } from "@/components/store/OrderProgress";
import { getPrefs, getT, localizeOrderItems } from "@/lib/prefs";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("account.title.account") };
}

export default async function AccountPage() {
  const user = await requireUser();
  const [t, { lang }] = await Promise.all([getT(), getPrefs()]);
  const dateFmt = new Intl.DateTimeFormat(lang === "en" ? "en-IN" : `${lang}-IN`, { day: "2-digit", month: "short", year: "numeric" });
  const orders = await Promise.all(
    (
      await prisma.order.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        include: { items: { select: { name: true, quantity: true, productId: true }, take: 3 }, _count: { select: { items: true } } },
      })
    ).map(async (o) => ({ ...o, items: await localizeOrderItems(o.items) })),
  );

  return (
    <div className="mx-auto max-w-[1200px] px-5 pb-12 pt-10 md:px-10">
      <AccountHeader firstName={user.name.split(" ")[0]} email={user.email} active="orders" />

      {!user.totpEnabled && (
        <div className="mb-10 flex flex-wrap items-center justify-between gap-4 border border-marigold/60 bg-marigold-soft px-6 py-5">
          <p className="text-sm">
            <span className="mr-2 font-mono text-[13px] tracking-[0.14em] text-maroon uppercase">{t("account.recommended")}</span>
            {t("account.recBody")}
          </p>
          <Link href="/account/security" className="btn btn-gold btn-sm">{t("account.turnOn2fa")}</Link>
        </div>
      )}

      {orders.length === 0 ? (
        <div className="border border-dashed border-ink/20 px-6 py-24 text-center">
          <p className="font-display text-4xl">
            {t("account.empty.a")} <span className="italic text-maroon">{t("account.empty.b")}</span>
          </p>
          <p className="mt-3 text-muted">{t("account.empty.body")}</p>
          <Link href="/shop" className="btn btn-primary mt-8">{t("account.startShopping")}</Link>
        </div>
      ) : (
        <ul className="space-y-5">
          {orders.map((o) => {
            const more = o._count.items - o.items.length;
            return (
              <li key={o.id}>
                <Link
                  href={`/account/orders/${o.id}`}
                  className="group grid gap-6 border border-ink/10 bg-paper p-6 transition-colors hover:border-ink/40 md:grid-cols-[1fr_1fr_auto] md:items-center md:p-8"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono text-sm">{o.orderNumber}</span>
                      <StatusBadge status={o.status} label={t(`account.status.${o.status}`, o.status.toLowerCase())} />
                    </div>
                    <p className="font-display text-2xl leading-tight">
                      {o.items.map((i) => i.name).join(", ")}
                      {more > 0 && <span className="text-muted"> {t("account.more", { n: more })}</span>}
                    </p>
                    <p className="font-mono text-[13px] tracking-[0.1em] text-muted uppercase">
                      {dateFmt.format(o.createdAt)} · {formatINR(o.total)}
                    </p>
                  </div>
                  <OrderProgress status={o.status} compact />
                  <span className="font-mono text-[13px] tracking-[0.14em] uppercase">
                    {t("account.details")} <span className="inline-block transition-transform group-hover:translate-x-1">→</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
