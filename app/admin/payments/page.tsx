import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { isSuper } from "@/lib/permissions";
import { formatDateTime, formatINR } from "@/lib/format";
import { siteUrl } from "@/lib/messaging";
import { activeZones } from "@/lib/shipping-zones";
import { paymentRows, publicPayConfig } from "@/lib/payment-gateways";
import { DEFAULT_RULES, PAY_LABEL, PAY_METHODS, methodsWhere, razorpayMode, type PayMethod } from "@/lib/payments";
import { PaymentMethodCard, type MethodRow } from "@/components/admin/PaymentForms";
import { togglePaymentMethod } from "./actions";

export const metadata = { title: "Payments" };

const ABOUT: Record<PayMethod, { where: string; about: string }> = {
  RAZORPAY: {
    where: "India (and abroad if ticked)",
    about: "Customers pay online by UPI, card, net banking or wallet in Razorpay's payment window. The order is marked paid automatically once Razorpay confirms it.",
  },
  UPI: {
    where: "India only",
    about: "Customers pay to the shop's UPI ID after ordering. Your team checks the money arrived, then sets the order's payment to Paid.",
  },
  COD: {
    where: "Shipping zones that allow it",
    about: "Customers pay when the parcel arrives. Indian numbers confirm their mobile with a one-time code first. Which zones allow it is set under Shipping.",
  },
  LINK: {
    where: "Outside India only",
    about: "Your team emails the customer a payment link after the order comes in, then sets the order's payment to Paid.",
  },
};

export default async function AdminPayments() {
  const me = await requirePermission("payments");
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [rows, cfg, zones, byMethod, online30, unpaidOnline] = await Promise.all([
    paymentRows(),
    publicPayConfig(),
    activeZones(),
    prisma.order.groupBy({ by: ["paymentMethod"], _count: true }),
    prisma.order.aggregate({ where: { paymentMethod: "RAZORPAY", paymentStatus: { not: "UNPAID" }, paidAt: { gte: since } }, _sum: { total: true }, _count: true }),
    prisma.order.findMany({
      where: { paymentMethod: "RAZORPAY", paymentStatus: "UNPAID", status: { not: "CANCELLED" } },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, orderNumber: true, name: true, total: true, createdAt: true },
    }),
  ]);
  const counts = new Map(byMethod.map((g) => [g.paymentMethod, g._count]));

  const methods: MethodRow[] = PAY_METHODS.map((key) => {
    const r = rows.get(key);
    const enabled = r ? r.enabled : DEFAULT_RULES[key].enabled;
    let problem: string | null = null;
    if (enabled && key === "RAZORPAY" && !(r?.keyId && r.keySecretEnc)) problem = "No keys saved yet, so checkout doesn't offer it.";
    else if (enabled && key === "COD" && !zones.some((z) => z.codAllowed)) problem = "No shipping zone that is on allows cash on delivery, so checkout doesn't offer it.";
    return {
      key,
      label: PAY_LABEL[key],
      ...ABOUT[key],
      enabled,
      problem,
      minOrder: r?.minOrder ?? null,
      maxOrder: r?.maxOrder ?? null,
      abroad: r?.abroad ?? false,
      upiId: r?.upiId ?? null,
      payeeName: r?.payeeName ?? null,
      keyId: r?.keyId ?? null,
      hasSecret: !!r?.keySecretEnc,
      hasWebhook: !!r?.webhookSecEnc,
      mode: key === "RAZORPAY" ? razorpayMode(r?.keyId) : null,
      checkedAt: r?.checkedAt ? formatDateTime(r.checkedAt) : null,
      orders: counts.get(key) ?? 0,
    };
  });

  // Can customers pay at all? Checked for India and for a typical country abroad, ignoring amount limits.
  const india = zones.find((z) => z.countries.includes("IN"));
  const abroadZone = zones.find((z) => !z.countries.includes("IN"));
  const indiaMethods = india ? methodsWhere(cfg, india, "IN") : [];
  const abroadMethods = abroadZone ? methodsWhere(cfg, abroadZone, abroadZone.countries.find((c) => c !== "*") ?? "US") : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl text-maroon">Payments</h1>
        <p className="max-w-3xl text-sm text-muted">
          How customers can pay. Switch each method on or off, limit it to certain order amounts, and connect Razorpay to take payments online.
          Changes apply to checkout straight away. Refunds are still recorded under <Link href="/admin/returns" className="text-teal underline">Returns</Link>; for an online payment, also issue the refund in the Razorpay dashboard.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card p-4">
          <p className="text-xs tracking-wider text-muted uppercase">Customers in India can pay by</p>
          <p className="mt-1 text-lg">{indiaMethods.length ? indiaMethods.map((m) => PAY_LABEL[m]).join(", ") : "Nothing"}</p>
          {india && !indiaMethods.length && <p className="mt-1 text-xs text-[#7d1b1b]">No method is on for India, so Indian customers can't check out.</p>}
        </div>
        <div className="card p-4">
          <p className="text-xs tracking-wider text-muted uppercase">Customers abroad can pay by</p>
          <p className="mt-1 text-lg">{abroadMethods === null ? "Not delivering abroad" : abroadMethods.length ? abroadMethods.map((m) => PAY_LABEL[m]).join(", ") : "Nothing"}</p>
          {abroadMethods !== null && !abroadMethods.length && <p className="mt-1 text-xs text-[#7d1b1b]">No method is on for orders abroad, so those customers can't check out.</p>}
        </div>
        <div className="card p-4">
          <p className="text-xs tracking-wider text-muted uppercase">Paid online, last 30 days</p>
          <p className="mt-1 text-2xl">{formatINR(online30._sum.total ?? 0)}</p>
          <p className="mt-1 text-xs text-muted">
            {online30._count} payment{online30._count === 1 ? "" : "s"}
            {unpaidOnline.length > 0 && <> · {unpaidOnline.length}{unpaidOnline.length === 10 ? "+" : ""} online order{unpaidOnline.length === 1 ? "" : "s"} waiting for payment (below)</>}
          </p>
        </div>
      </div>

      <div className="space-y-4">
        {methods.map((m) => (
          <PaymentMethodCard key={m.key} m={m} canEditKeys={isSuper(me.permissions)} webhookUrl={`${siteUrl()}/api/webhooks/razorpay`}>
            {!(m.key === "RAZORPAY" && !m.hasSecret && !m.enabled) && (
              <form action={togglePaymentMethod}>
                <input type="hidden" name="key" value={m.key} />
                <button className={`btn btn-sm ${m.enabled ? "btn-outline" : "btn-gold"}`}>{m.enabled ? "Switch off" : "Switch on"}</button>
              </form>
            )}
          </PaymentMethodCard>
        ))}
      </div>
      {unpaidOnline.length > 0 && (
        <div className="card p-5">
          <h2 className="font-display text-2xl">Online orders waiting for payment</h2>
          <p className="mt-1 text-sm text-muted">The customer closed the payment window or the payment failed. They can pay from their order page. Their stock stays held until you cancel the order.</p>
          <ul className="mt-3 divide-y divide-line text-sm">
            {unpaidOnline.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-3 py-2">
                <Link href={`/admin/orders/${o.id}`} className="font-mono text-teal underline">{o.orderNumber}</Link>
                <span>{o.name}</span>
                <span className="font-mono">{formatINR(o.total)}</span>
                <span className="ml-auto text-xs text-muted">{formatDateTime(o.createdAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-muted">Amounts are in rupees and checked against the order total (after discounts, with delivery). Orders already placed keep the method they were placed with.</p>
    </div>
  );
}
