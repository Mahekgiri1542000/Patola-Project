import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { formatDateTime, formatINR, ORDER_STATUSES } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { RevenueChart, Sparkline } from "@/components/admin/RevenueChart";
import { Icon, type IconName } from "@/components/admin/icons";

export const metadata = { title: "Dashboard" };

const LOW_STOCK = 3;
const RANGES = [7, 30, 90] as const;
type Range = (typeof RANGES)[number];
const DAY = 86_400_000;

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Change from the previous period, in percent. null when there is nothing to compare with. */
const change = (now: number, before: number) => (before === 0 ? (now === 0 ? 0 : null) : Math.round(((now - before) / before) * 100));

function Delta({ pct, range }: { pct: number | null; range: number }) {
  if (pct === null) return <span className="text-[11.5px] text-muted">New this period</span>;
  const up = pct > 0, flat = pct === 0;
  return (
    <span className="inline-flex items-center gap-1.5 text-[11.5px] text-muted">
      <span
        className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold tabular-nums ${
          flat ? "bg-ink/[0.06] text-ink/70" : up ? "bg-[#e3f1e6] text-[#1f6b35]" : "bg-[#f8e6e4] text-[#8a1c1c]"
        }`}
      >
        {!flat && <Icon name={up ? "arrowUp" : "arrowDown"} size={12} />}
        {flat ? "0%" : `${Math.abs(pct)}%`}
      </span>
      vs previous {range} days
    </span>
  );
}

function Kpi({ label, value, pct, range, spark, href, icon, delay }: {
  label: string; value: string; pct: number | null; range: number; spark: number[]; href: string; icon: IconName; delay: number;
}) {
  return (
    <Link href={href} className="card adm-tile adm-rise group relative flex flex-col overflow-hidden p-5" style={{ animationDelay: `${delay}s` }}>
      <div className="flex items-center justify-between">
        <p className="text-[13px] text-muted">{label}</p>
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-maroon/[0.07] text-maroon transition-colors group-hover:bg-maroon group-hover:text-ivory">
          <Icon name={icon} size={16} />
        </span>
      </div>
      <p className="mt-3 text-[28px] font-semibold tracking-[-0.02em] tabular-nums">{value}</p>
      <div className="mt-1"><Delta pct={pct} range={range} /></div>
      <Sparkline values={spark} className="mt-4 h-9 w-full" />
    </Link>
  );
}

function CardHead({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-start justify-between gap-4">
      <div>
        <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink" style={{ fontFamily: "var(--font-sans)", letterSpacing: "-0.01em" }}>{title}</h2>
        {sub && <p className="mt-0.5 text-[12.5px] text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const [admin, sp] = await Promise.all([requirePermission("dashboard"), searchParams]);
  const range: Range = (RANGES as readonly number[]).includes(Number(sp.range)) ? (Number(sp.range) as Range) : 30;

  const now = new Date();
  const since = new Date(now.getTime() - (range - 1) * DAY);
  since.setHours(0, 0, 0, 0);
  const prevSince = new Date(since.getTime() - range * DAY);
  const notCancelled = { status: { not: "CANCELLED" } };

  const [periodOrders, prevAgg, prevCustomers, periodCustomers, byStatus, lowStock, recent, top, pendingOrders, openReturns, waitingChats] = await Promise.all([
    // Revenue is net of refunds on returned orders (cancelled orders are left out altogether).
    prisma.order.findMany({ where: { ...notCancelled, createdAt: { gte: since } }, select: { createdAt: true, total: true, returns: { where: { status: "REFUNDED" }, select: { refundAmount: true } } } }),
    prisma.order.aggregate({ where: { ...notCancelled, createdAt: { gte: prevSince, lt: since } }, _sum: { total: true }, _count: true }),
    prisma.user.count({ where: { role: "CUSTOMER", createdAt: { gte: prevSince, lt: since } } }),
    prisma.user.findMany({ where: { role: "CUSTOMER", createdAt: { gte: since } }, select: { createdAt: true } }),
    prisma.order.groupBy({ by: ["status"], _count: true }),
    prisma.product.findMany({ where: { active: true, stock: { lte: LOW_STOCK } }, orderBy: { stock: "asc" }, take: 6, select: { id: true, name: true, stock: true, sku: true } }),
    prisma.order.findMany({ orderBy: { createdAt: "desc" }, take: 7 }),
    prisma.orderItem.groupBy({
      by: ["productId", "name"],
      where: { order: { ...notCancelled, createdAt: { gte: since } } },
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: 5,
    }),
    prisma.order.count({ where: { status: "PENDING" } }),
    prisma.returnRequest.count({ where: { status: "REQUESTED" } }),
    prisma.chatThread.count({ where: { status: { not: "CLOSED" }, unreadAdmin: { gt: 0 } } }),
  ]);

  // One row per day of the period, empty days included.
  const series = Array.from({ length: range }, (_, i) => ({ date: dayKey(new Date(since.getTime() + i * DAY)), revenue: 0, orders: 0, customers: 0 }));
  const at = new Map(series.map((s, i) => [s.date, i]));
  for (const o of periodOrders) {
    const i = at.get(dayKey(o.createdAt));
    const refunded = o.returns.reduce((n, r) => n + (r.refundAmount ?? 0), 0);
    if (i !== undefined) { series[i].revenue += Math.max(0, o.total - refunded); series[i].orders++; }
  }
  for (const c of periodCustomers) {
    const i = at.get(dayKey(c.createdAt));
    if (i !== undefined) series[i].customers++;
  }

  const revenue = series.reduce((s, d) => s + d.revenue, 0);
  const orders = periodOrders.length;
  const aov = orders ? Math.round(revenue / orders) : 0;
  const prevRefunds = await prisma.returnRequest.aggregate({
    where: { status: "REFUNDED", order: { ...notCancelled, createdAt: { gte: prevSince, lt: since } } },
    _sum: { refundAmount: true },
  });
  const prevRevenue = Math.max(0, (prevAgg._sum.total ?? 0) - (prevRefunds._sum.refundAmount ?? 0));
  const prevAov = prevAgg._count ? Math.round(prevRevenue / prevAgg._count) : 0;
  // Running average order value, so the sparkline shows its trend rather than daily noise.
  let runRev = 0, runOrd = 0;
  const aovSpark = series.map((d) => ((runRev += d.revenue), (runOrd += d.orders), runOrd ? runRev / runOrd : 0));

  const statusCount = Object.fromEntries(byStatus.map((s) => [s.status, s._count])) as Record<string, number>;
  const statusMax = Math.max(1, ...ORDER_STATUSES.map((s) => statusCount[s] ?? 0));
  const topMax = Math.max(1, ...top.map((t) => t._sum.quantity ?? 0));

  const hour = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(now));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const today = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(now);

  const attention = [
    { n: pendingOrders, label: "orders waiting to be confirmed", href: "/admin/orders?status=PENDING", icon: "orders" as IconName },
    { n: openReturns, label: "new return requests", href: "/admin/returns", icon: "returns" as IconName },
    { n: waitingChats, label: "chats waiting for a reply", href: "/admin/chat", icon: "chat" as IconName },
    { n: lowStock.length, label: `products with ${LOW_STOCK} or fewer left`, href: "/admin/products?stock=low", icon: "alert" as IconName },
  ].filter((a) => a.n > 0);

  return (
    <div className="space-y-6">
      {/* Greeting + period switch */}
      <div className="adm-rise flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[13px] text-muted">{today}</p>
          <h1 className="mt-1 text-[clamp(2rem,3.4vw,2.75rem)] leading-tight">
            {greeting}, <span className="italic text-maroon">{admin.name.split(" ")[0]}</span>
          </h1>
        </div>
        <div className="flex rounded-xl border border-line bg-paper p-1 text-[13px]" role="group" aria-label="Period">
          {RANGES.map((r) => (
            <Link
              key={r}
              href={r === 30 ? "/admin" : `/admin?range=${r}`}
              aria-current={r === range ? "true" : undefined}
              className={`rounded-lg px-3.5 py-1.5 transition-colors ${r === range ? "bg-ink text-ivory shadow-sm" : "text-muted hover:text-ink"}`}
            >
              {r} days
            </Link>
          ))}
        </div>
      </div>

      {/* Needs attention */}
      {attention.length > 0 && (
        <div className="adm-rise flex flex-wrap gap-2" style={{ animationDelay: "0.05s" }}>
          {attention.map((a) => (
            <Link
              key={a.href}
              href={a.href}
              className="group inline-flex items-center gap-2.5 rounded-full border border-marigold/40 bg-marigold-soft/70 py-1.5 pl-1.5 pr-4 text-[13px] transition-colors hover:border-marigold hover:bg-marigold-soft"
            >
              <span className="grid h-7 w-7 place-items-center rounded-full bg-marigold text-ink"><Icon name={a.icon} size={14} /></span>
              <span><b className="font-semibold tabular-nums">{a.n}</b> {a.label}</span>
              <Icon name="arrowRight" size={14} className="text-muted transition-transform group-hover:translate-x-0.5" />
            </Link>
          ))}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Revenue" value={formatINR(revenue)} pct={change(revenue, prevRevenue)} range={range} spark={series.map((d) => d.revenue)} href="/admin/orders" icon="dashboard" delay={0.08} />
        <Kpi label="Orders" value={String(orders)} pct={change(orders, prevAgg._count)} range={range} spark={series.map((d) => d.orders)} href="/admin/orders" icon="orders" delay={0.12} />
        <Kpi label="Average order" value={formatINR(aov)} pct={change(aov, prevAov)} range={range} spark={aovSpark} href="/admin/orders" icon="coupons" delay={0.16} />
        <Kpi label="New customers" value={String(periodCustomers.length)} pct={change(periodCustomers.length, prevCustomers)} range={range} spark={series.map((d) => d.customers)} href="/admin/customers" icon="customers" delay={0.2} />
      </div>

      {/* Revenue chart + status */}
      <div className="grid gap-4 xl:grid-cols-3">
        <section className="card adm-rise p-5 md:p-6 xl:col-span-2" style={{ animationDelay: "0.24s" }}>
          <CardHead
            title="Revenue"
            sub={`Daily, last ${range} days · cancelled orders excluded`}
            action={<p className="text-right"><span className="block text-[20px] font-semibold tabular-nums">{formatINR(revenue)}</span><span className="text-[12px] text-muted">{orders} orders</span></p>}
          />
          <RevenueChart data={series} />
        </section>

        <section className="card adm-rise p-5 md:p-6" style={{ animationDelay: "0.28s" }}>
          <CardHead title="Orders by status" sub="All time" action={<Link href="/admin/orders" className="text-[12.5px] text-maroon hover:underline">View all</Link>} />
          <ul className="space-y-3.5">
            {ORDER_STATUSES.map((s, i) => {
              const c = statusCount[s] ?? 0;
              return (
                <li key={s}>
                  <Link href={`/admin/orders?status=${s}`} className="group block">
                    <div className="mb-1.5 flex items-center justify-between">
                      <StatusBadge status={s} />
                      <span className="text-[13px] font-semibold tabular-nums">{c}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-ink/[0.06]">
                      <div className="adm-bar h-full rounded-full bg-maroon/80 transition-colors group-hover:bg-maroon" style={{ width: `${(c / statusMax) * 100}%`, animationDelay: `${0.35 + i * 0.06}s` }} />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      {/* Top sellers + low stock */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card adm-rise p-5 md:p-6" style={{ animationDelay: "0.32s" }}>
          <CardHead title="Top sellers" sub={`Pieces sold, last ${range} days`} />
          {top.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">No sales in this period yet.</p>
          ) : (
            <ol className="space-y-4">
              {top.map((t, i) => (
                <li key={`${t.productId}-${t.name}`} className="flex items-center gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-ink/[0.05] text-[12px] font-semibold text-muted">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex justify-between gap-3 text-[13.5px]">
                      {t.productId ? (
                        <Link href={`/admin/products/${t.productId}`} className="truncate hover:text-maroon">{t.name}</Link>
                      ) : (
                        <span className="truncate">{t.name}</span>
                      )}
                      <span className="shrink-0 font-semibold tabular-nums">{t._sum.quantity}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-ink/[0.06]">
                      <div className="adm-bar h-full rounded-full bg-marigold" style={{ width: `${((t._sum.quantity ?? 0) / topMax) * 100}%`, animationDelay: `${0.4 + i * 0.06}s` }} />
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="card adm-rise p-5 md:p-6" style={{ animationDelay: "0.36s" }}>
          <CardHead title="Low stock" sub={`${LOW_STOCK} or fewer pieces left`} action={<Link href="/admin/products?stock=low" className="text-[12.5px] text-maroon hover:underline">Manage</Link>} />
          {lowStock.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">Everything is well stocked.</p>
          ) : (
            <ul className="divide-y divide-line/70">
              {lowStock.map((p) => (
                <li key={p.id}>
                  <Link href={`/admin/products/${p.id}`} className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-[13.5px] hover:bg-ink/[0.03]">
                    <span className="min-w-0">
                      <span className="block truncate">{p.name}</span>
                      <span className="font-mono text-[11px] text-muted">{p.sku}</span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${p.stock === 0 ? "bg-[#f8e6e4] text-[#8a1c1c]" : "bg-marigold-soft text-[#7a5300]"}`}>
                      {p.stock === 0 ? "Sold out" : `${p.stock} left`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Recent orders */}
      <section className="card adm-rise overflow-hidden" style={{ animationDelay: "0.4s" }}>
        <div className="p-5 pb-0 md:p-6 md:pb-0">
          <CardHead title="Recent orders" sub="The latest 7, any status" action={<Link href="/admin/orders" className="text-[12.5px] text-maroon hover:underline">All orders</Link>} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[13.5px]">
            <thead className="bg-ink/[0.03] text-left text-[11.5px] text-muted">
              <tr>
                <th className="px-6 py-2.5">Order</th>
                <th className="px-6 py-2.5">Customer</th>
                <th className="px-6 py-2.5">Placed</th>
                <th className="px-6 py-2.5 text-right">Total</th>
                <th className="px-6 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {recent.map((o) => (
                <tr key={o.id} className="hover:bg-ink/[0.025]">
                  <td className="px-6 py-3"><Link href={`/admin/orders/${o.id}`} className="font-mono text-[12.5px] font-medium text-maroon hover:underline">{o.orderNumber}</Link></td>
                  <td className="px-6 py-3">
                    <span className="flex items-center gap-2.5">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sand text-[11px] font-semibold text-ink/70">
                        {o.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase()}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate">{o.name}</span>
                        <span className="block text-[11.5px] text-muted">{o.city}</span>
                      </span>
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-6 py-3 text-muted">{formatDateTime(o.createdAt)}</td>
                  <td className="px-6 py-3 text-right font-semibold tabular-nums">{formatINR(o.total)}</td>
                  <td className="px-6 py-3"><StatusBadge status={o.status} /></td>
                </tr>
              ))}
              {recent.length === 0 && <tr><td colSpan={5} className="px-6 py-10 text-center text-muted">No orders yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
