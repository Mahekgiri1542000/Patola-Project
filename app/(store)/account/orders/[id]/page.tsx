import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { formatINR, returnDeadline } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { OrderProgress } from "@/components/store/OrderProgress";
import { ShipmentTimeline } from "@/components/store/ShipmentTimeline";
import { LiveRefresh } from "@/components/store/LiveRefresh";
import { ReturnForm } from "@/components/store/ReturnForm";
import { getPrefs, getT, localizeOrderItems } from "@/lib/prefs";
import { countryName } from "@/lib/shipping-rates";
import { payKey } from "@/lib/payments";
import { publicPayConfig, upiPayment } from "@/lib/payment-gateways";
import { OnlinePay } from "@/components/store/OnlinePay";

/** Dates in the visitor's language ("hi" → hi-IN). */
function dateFmt(lang: string, opts: Intl.DateTimeFormatOptions) {
  try {
    return new Intl.DateTimeFormat(lang.includes("-") ? lang : `${lang}-IN`, opts);
  } catch {
    return new Intl.DateTimeFormat("en-IN", opts);
  }
}

/** Return reasons are stored in English; show them translated. */
const reasonKey = (r: string) => `returns.reason.${r.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "")}`;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const order = await prisma.order.findFirst({ where: { id, userId: user.id }, select: { orderNumber: true } });
  const t = await getT();
  return { title: order ? t("orders.pageTitle", { number: order.orderNumber }) : t("account.title.account") };
}

export default async function CustomerOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  // Scoped to the signed-in user: customers can never open someone else's order.
  const found = await prisma.order.findFirst({
    where: { id, userId: user.id },
    include: { items: true, shipmentEvents: { orderBy: { occurredAt: "desc" } }, returns: { orderBy: { createdAt: "desc" } } },
  });
  if (!found) notFound();
  const order = { ...found, items: await localizeOrderItems(found.items) };
  const t = await getT();
  const { lang } = await getPrefs();
  const fDate = (d: Date) => dateFmt(lang, { day: "2-digit", month: "short", year: "numeric" }).format(d);
  const fDateTime = (d: Date) => dateFmt(lang, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(d);
  const tr = (key: string, fallback: string) => t(key, fallback);

  const openReturn = order.returns.find((r) => r.status !== "REJECTED");
  const deadline = returnDeadline(order);
  const canReturn = !openReturn && deadline !== null && deadline > new Date();
  const canCancel = !openReturn && ["PENDING", "CONFIRMED"].includes(order.status);
  const inTransit = order.status === "SHIPPED";
  // Still to pay: online orders get "Pay now"; UPI orders see the shop's UPI details (if set in Admin → Payments).
  const unpaid = order.paymentStatus === "UNPAID" && order.status !== "CANCELLED";
  const payOnline = unpaid && order.paymentMethod === "RAZORPAY";
  const upiCfg = unpaid && order.paymentMethod === "UPI" ? (await publicPayConfig()).upi : null;
  const upi = upiCfg ? await upiPayment(upiCfg, order.total, order.orderNumber) : null;

  return (
    <div className="mx-auto max-w-[1200px] px-5 pb-12 pt-10 md:px-10">
      <Link href="/account" className="font-mono text-[13px] tracking-[0.14em] text-muted uppercase link-line hover:text-ink">
        {t("orders.back")}
      </Link>

      <div className="mb-14 mt-8 flex flex-wrap items-end justify-between gap-6 border-b border-ink/15 pb-10">
        <div>
          <p className="eyebrow mb-4">{t("orders.placed", { date: fDateTime(order.createdAt) })}</p>
          <h1 className="font-mono text-[clamp(2rem,5vw,3.5rem)] leading-none tracking-tight">{order.orderNumber}</h1>
        </div>
        <StatusBadge status={order.status} label={tr(`orders.status.${order.status}`, order.status.toLowerCase())} />
      </div>

      <div className="mb-16 max-w-3xl">
        <OrderProgress status={order.status} />
      </div>

      <div className="grid gap-14 lg:grid-cols-[1fr_380px]">
        <div className="space-y-16">
          <section>
            <div className="mb-6 flex flex-wrap items-baseline justify-between gap-4">
              <h2 className="text-4xl">{t("orders.tracking")}</h2>
              {inTransit && <LiveRefresh seconds={60} />}
            </div>
            <ShipmentTimeline
              courier={order.courier}
              trackingNumber={order.trackingNumber}
              trackingUrl={order.trackingUrl}
              events={order.shipmentEvents.map(({ id, status, location, note, occurredAt }) => ({ id, status, location, note, occurredAt }))}
              orderStatus={order.status}
            />
          </section>

          <section>
            <h2 className="mb-6 text-4xl">{t("orders.items")}</h2>
            <ul className="divide-y divide-ink/10 border-y border-ink/10">
              {order.items.map((i) => (
                <li key={i.id} className="flex items-baseline justify-between gap-4 py-5">
                  <span className="font-display text-2xl leading-tight">
                    {i.name} <span className="font-mono text-xs text-muted">× {i.quantity}</span>
                  </span>
                  <span className="font-mono text-sm">{formatINR(i.price * i.quantity)}</span>
                </li>
              ))}
            </ul>
            <dl className="space-y-2 pt-6 text-sm">
              <div className="flex justify-between"><dt className="text-muted">{t("orders.subtotal")}</dt><dd className="font-mono">{formatINR(order.subtotal)}</dd></div>
              {order.discount > 0 && (
                <div className="flex justify-between"><dt className="text-muted">{t("orders.coupon", { code: order.couponCode ?? "" })}</dt><dd className="font-mono text-teal">−{formatINR(order.discount)}</dd></div>
              )}
              {order.offerDiscount > 0 && (
                <div className="flex justify-between gap-3"><dt className="text-muted">{t("orders.offer", { name: order.offerName ?? "" })}</dt><dd className="shrink-0 font-mono text-teal">−{formatINR(order.offerDiscount)}</dd></div>
              )}
              <div className="flex justify-between"><dt className="text-muted">{t("orders.shipping")}</dt><dd className="font-mono">{order.shipping ? formatINR(order.shipping) : t("orders.free")}</dd></div>
              <div className="flex items-baseline justify-between border-t border-ink/10 pt-4"><dt className="text-lg">{t("orders.total")}</dt><dd className="font-mono text-2xl">{formatINR(order.total)}</dd></div>
            </dl>
          </section>
        </div>

        <aside className="h-fit space-y-8 bg-paper p-7">
          <div>
            <h3 className="eyebrow mb-3">{t("orders.shipTo")}</h3>
            <p className="leading-relaxed">
              {order.name}
              <br />
              {order.address}
              <br />
              {order.country === "IN" ? <>{order.city}, {t(`state.${order.state}`, order.state)} {order.pincode}</> : <>{order.city}{order.state && `, ${order.state}`} {order.pincode}<br />{countryName(order.country, lang)}</>}
              <br />
              <span className="font-mono text-sm">{order.phone}</span>
            </p>
          </div>
          <div className="border-t border-ink/10 pt-6">
            <h3 className="eyebrow mb-3">{t("orders.payment")}</h3>
            <p className="flex flex-wrap items-center gap-3">
              {t(`orders.${payKey(order.paymentMethod)}`)}
              <StatusBadge status={order.paymentStatus} label={tr(`orders.pay.${order.paymentStatus}`, order.paymentStatus.toLowerCase())} />
            </p>
            {payOnline && <div className="mt-4"><OnlinePay orderId={order.id} total={order.total} /></div>}
            {upi && (
              <div className="mt-4 space-y-2 text-sm">
                <p className="text-muted">{t("pay.upiTo", { amt: formatINR(order.total), number: order.orderNumber })}</p>
                <p className="font-mono break-all select-all">{upi.id}</p>
                <a href={upi.link} className="btn btn-outline btn-sm sm:hidden">{t("pay.upiApp")}</a>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {upi.qr && <img src={upi.qr} alt="" width={140} height={140} className="hidden border border-line sm:block" />}
              </div>
            )}
          </div>

          {openReturn && (
            <div className="border-t border-ink/10 pt-6">
              <h3 className="eyebrow mb-3">{openReturn.type === "CANCEL" ? t("orders.cancelRefund") : t("orders.returnRequest")}</h3>
              <div className="space-y-2 text-sm">
                <StatusBadge status={openReturn.status} label={tr(`returns.status.${openReturn.status}`, openReturn.status.toLowerCase())} />
                <p className="text-muted">{tr(`returns.copy.${openReturn.status}`, "")}</p>
                <p><span className="text-muted">{t("orders.reason")}</span> {tr(reasonKey(openReturn.reason), openReturn.reason)}</p>
                {openReturn.refundAmount != null && <p><span className="text-muted">{t("orders.refund")}</span> <span className="font-mono">{formatINR(openReturn.refundAmount)}</span>{openReturn.refundRef && <span className="text-muted"> · {t("orders.ref", { ref: openReturn.refundRef })}</span>}</p>}
                {openReturn.adminNote && <p className="bg-ivory p-3">{openReturn.adminNote}</p>}
                <p className="font-mono text-[13px] text-muted">{t("orders.requested", { date: fDate(openReturn.createdAt) })}</p>
              </div>
            </div>
          )}
          {order.returns.filter((r) => r.status === "REJECTED").map((r) => (
            <div key={r.id} className="border-t border-ink/10 pt-6 text-sm">
              <h3 className="eyebrow mb-2">{t("orders.earlier")}</h3>
              <StatusBadge status="REJECTED" label={t("returns.status.REJECTED")} />
              {r.adminNote && <p className="mt-2 text-muted">{r.adminNote}</p>}
            </div>
          ))}

          {(canCancel || canReturn) && (
            <div className="border-t border-ink/10 pt-6">
              <ReturnForm orderId={order.id} type={canCancel ? "CANCEL" : "RETURN"} deadline={deadline ? fDate(deadline) : undefined} />
            </div>
          )}
          <p className="border-t border-ink/10 pt-6 text-xs text-muted">
            {t("orders.policyPre")} <Link href="/policies/returns" className="link-line">{t("orders.policyReturns")}</Link> {t("orders.policyAnd")}{" "}
            <Link href="/policies/shipping" className="link-line">{t("orders.policyShipping")}</Link>{t("orders.policyPost")}
          </p>
        </aside>
      </div>
    </div>
  );
}
