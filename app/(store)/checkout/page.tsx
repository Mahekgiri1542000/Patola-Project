import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { formatINR } from "@/lib/format";
import { getPrefs, getT, localizeCoupons } from "@/lib/prefs";
import { countryName, shippableCountries } from "@/lib/shipping-rates";
import { activeZones } from "@/lib/shipping-zones";
import type { T } from "@/lib/i18n";
import { otpMode, verifiedPhones } from "@/lib/otp";
import { CheckoutForm } from "./CheckoutForm";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("bag.checkout") };
}

/** Same wording as describeCoupon, in the visitor's language. Amounts stay in INR at checkout. */
function couponLabel(c: { type: string; value: number; minSubtotal: number; maxDiscount: number | null }, t: T) {
  const parts = [c.type === "PERCENT" ? t("checkout.cpnPct", { n: c.value }) : t("checkout.cpnAmt", { amt: formatINR(c.value) })];
  if (c.minSubtotal > 0) parts.push(t("checkout.cpnAbove", { amt: formatINR(c.minSubtotal) }));
  if (c.type === "PERCENT" && c.maxDiscount) parts.push(t("checkout.cpnUpTo", { amt: formatINR(c.maxDiscount) }));
  return parts.join(" ");
}

export default async function CheckoutPage() {
  const user = await requireUser("/checkout");
  const t = await getT();
  const now = new Date();
  // Coupons the shop chose to advertise are offered as one-click suggestions.
  const offers = await prisma.coupon.findMany({
    where: {
      active: true,
      showOnProduct: true,
      AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
    },
    orderBy: { createdAt: "desc" },
    take: 3,
  });
  // Destinations come from the shipping zones that are switched on (Admin → Shipping).
  const [zones, { lang }, last] = await Promise.all([
    activeZones(),
    getPrefs(),
    prisma.order.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, select: { country: true } }),
  ]);
  const codes = shippableCountries(zones);
  const countries = codes.map((c) => ({ code: c, name: countryName(c, lang) }));
  const country = last && codes.includes(last.country) ? last.country : codes.includes("IN") ? "IN" : (codes[0] ?? "IN");
  return (
    <div className="mx-auto max-w-[1400px] px-5 pb-12 pt-10 md:px-10">
      <CheckoutForm
        defaults={{ name: user.name, email: user.email, phone: user.phone ?? "" }}
        otp={{ mode: otpMode(), verified: await verifiedPhones(user.id) }}
        shipping={{ zones, countries, country }}
        offers={(await localizeCoupons(offers)).map((c) => ({ code: c.code, label: c.description || couponLabel(c, t) }))}
      />
    </div>
  );
}
