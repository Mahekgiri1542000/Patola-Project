"use client";

import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { ProductImage } from "@/components/PatolaArt";
import { formatINR } from "@/lib/format";
import { usePrefs } from "@/components/prefs/PrefsProvider";
import { Field, SelectField, TextAreaField } from "@/components/forms/Field";
import { placeOrder, previewCoupon, quoteOffers, type CheckoutState, type CouponPreview, type OfferQuote } from "./actions";
import { PhoneVerify } from "./PhoneVerify";
import { shippingFee, zoneFor, type Zone } from "@/lib/shipping-rates";
import { methodsFor, type PayConfig, type PayMethod } from "@/lib/payments";
import { OnlinePay } from "@/components/store/OnlinePay";

type Offer = { code: string; label: string };
type Applied = Extract<CouponPreview, { ok: true }>;

function CouponBox({ items, applied, onApply, offers }: {
  items: { productId: string; quantity: number }[];
  applied: Applied | null;
  onApply: (c: Applied | null) => void;
  offers: Offer[];
}) {
  const { t } = usePrefs();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const itemsKey = JSON.stringify(items);

  const apply = (c: string) =>
    start(async () => {
      setError(undefined);
      const res = await previewCoupon(c, items);
      if (res.ok) {
        onApply(res);
        setCode("");
      } else {
        onApply(null);
        setError(res.error);
      }
    });

  // Re-check when the bag changes (the minimum spend may no longer be met).
  useEffect(() => {
    if (applied) apply(applied.code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey]);

  if (applied) {
    return (
      <div className="flex items-start justify-between gap-3 border border-dashed border-teal/50 bg-teal-soft/40 p-4">
        <div>
          <p className="font-mono text-sm tracking-[0.1em] text-teal">{t("checkout.cpnApplied", { code: applied.code })}</p>
          <p className="mt-0.5 text-xs text-muted">{applied.label}</p>
        </div>
        <button type="button" className="font-mono text-[10px] tracking-[0.14em] text-muted uppercase link-line" onClick={() => onApply(null)}>
          {t("bag.remove")}
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <label htmlFor="coupon-code" className="sr-only">{t("checkout.cpnCode")}</label>
        <input
          id="coupon-code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (code) apply(code);
            }
          }}
          placeholder={t("checkout.cpnCode")}
          maxLength={24}
          autoComplete="off"
          className="input flex-1 font-mono uppercase tracking-[0.1em]"
        />
        <button type="button" className="btn btn-outline btn-sm" disabled={!code || pending} onClick={() => apply(code)}>
          {pending ? "…" : t("checkout.cpnApply")}
        </button>
      </div>
      {error && <p className="text-xs text-[#7d1b1b]" role="alert">{error}</p>}
      {offers.length > 0 && (
        <ul className="space-y-1 pt-1">
          {offers.map((o) => (
            <li key={o.code} className="flex items-center justify-between gap-3 text-xs">
              <span className="text-muted"><span className="font-mono text-ink">{o.code}</span> · {o.label}</span>
              <button type="button" className="font-mono text-[10px] tracking-[0.14em] text-maroon uppercase link-line" disabled={pending} onClick={() => apply(o.code)}>
                {t("checkout.cpnUse")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const STATES = ["Andhra Pradesh", "Assam", "Bihar", "Chhattisgarh", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Odisha", "Punjab", "Rajasthan", "Tamil Nadu", "Telangana", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Other"];

function Steps({ current }: { current: 1 | 2 | 3 }) {
  const { t } = usePrefs();
  const steps = [t("checkout.stepBag"), t("checkout.stepDetails"), t("checkout.stepConfirm")];
  return (
    <ol className="flex items-center gap-3 font-mono text-[10px] tracking-[0.14em] uppercase sm:gap-5">
      {steps.map((s, i) => {
        const n = i + 1;
        const done = n < current;
        const on = n === current;
        return (
          <li key={s} className="flex items-center gap-3 sm:gap-5">
            {i > 0 && <span className={`h-px w-6 sm:w-12 ${done || on ? "bg-ink" : "bg-ink/20"}`} aria-hidden />}
            <span className={`flex items-center gap-2 ${on ? "text-ink" : done ? "text-ink/70" : "text-muted/60"}`} aria-current={on ? "step" : undefined}>
              <span className={`grid h-5 w-5 place-items-center rounded-full text-[9px] ${on ? "bg-maroon text-ivory" : done ? "bg-ink text-ivory" : "border border-current"}`}>
                {done ? "✓" : n}
              </span>
              {n === 1 && done ? <Link href="/cart" className="link-line">{s}</Link> : s}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Section({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <fieldset className="grid gap-x-10 gap-y-7 border-t border-ink/15 pt-8 sm:grid-cols-2">
      <legend className="sr-only">{title}</legend>
      <div className="flex items-baseline gap-4 sm:col-span-2" aria-hidden>
        <span className="font-mono text-xs text-maroon">{n}</span>
        <span className="font-display text-4xl">{title}</span>
      </div>
      {children}
    </fieldset>
  );
}

/** After ordering with UPI: the shop's UPI ID, a link that opens the customer's UPI app, and a QR code. */
function UpiDetails({ upi, total, orderNumber }: { upi: NonNullable<NonNullable<CheckoutState>["upi"]>; total: number; orderNumber: string }) {
  const { t } = usePrefs();
  return (
    <div className="space-y-3 border border-line p-5">
      <p className="eyebrow">{t("pay.upiTitle")}</p>
      <p className="text-sm text-muted">{t("pay.upiTo", { amt: formatINR(total), number: orderNumber })}</p>
      <p className="font-mono text-lg break-all select-all">{upi.id}</p>
      <a href={upi.link} className="btn btn-primary sm:hidden">{t("pay.upiApp")}</a>
      {upi.qr && (
        <div className="hidden sm:block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={upi.qr} alt="" width={160} height={160} className="border border-line" />
          <p className="mt-1 text-xs text-muted">{t("pay.upiScan")}</p>
        </div>
      )}
      <p className="text-xs text-muted">{t("pay.upiAfter")}</p>
    </div>
  );
}

export function CheckoutForm({ defaults, offers, otp, shipping, payments }: {
  defaults: { name: string; email: string; phone: string };
  offers: Offer[];
  otp: { mode: "cod" | "all" | "off"; verified: string[] };
  shipping: { zones: Zone[]; countries: { code: string; name: string }[]; country: string };
  payments: PayConfig;
}) {
  const { items, subtotal, clear, ready } = useCart();
  const { t, money, cur } = usePrefs();
  // Orders are charged in INR; show the visitor's currency alongside as an estimate.
  const approx = (n: number) => (cur !== "INR" ? ` (≈ ${money(n)})` : "");
  const [state, action, pending] = useActionState<CheckoutState, FormData>(placeOrder, undefined);
  const [coupon, setCoupon] = useState<Applied | null>(null);
  const lineItems = items.map((i) => ({ productId: i.productId, quantity: i.quantity }));
  // Automatic offer (BOGO etc.), worked out on the server for the current bag.
  const [offer, setOffer] = useState<OfferQuote | null>(null);
  const bagKey = JSON.stringify(lineItems);
  useEffect(() => {
    if (!ready || !lineItems.length) return;
    let live = true;
    quoteOffers(lineItems).then((q) => live && setOffer(q)).catch(() => live && setOffer(null));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bagKey, ready]);
  const offerOff = offer ? Math.min(offer.discount, subtotal) : 0;
  const discount = coupon ? Math.min(coupon.discount, subtotal - offerOff) : 0;
  // Destination: decides the delivery charge (same sums the server does) and which payment methods are offered.
  const [country, setCountry] = useState(shipping.country);
  const india = country === "IN";
  const zone = zoneFor(shipping.zones, country);
  const pieces = items.reduce((n, i) => n + i.quantity, 0);
  const fee = zone ? shippingFee(zone, subtotal, pieces) : 0;
  const total = subtotal - offerOff - discount + fee;
  // Methods switched on in Admin → Payments, for this destination and order total.
  const methods: PayMethod[] = zone ? methodsFor(payments, zone, country, total) : [];
  // Mobile-number check: only for the payment methods that need it, and only for numbers not verified before.
  // The code goes by Indian SMS, so it applies to Indian numbers only.
  const [phone, setPhone] = useState(defaults.phone);
  const [picked, setMethod] = useState<PayMethod>("COD");
  const method = methods.includes(picked) ? picked : methods[0];
  const [phoneOk, setPhoneOk] = useState(false);
  const otpNeeded = india && otp.mode !== "off" && (otp.mode === "all" || method === "COD") && !otp.verified.includes(phone);
  const blocked = (otpNeeded && !phoneOk) || !zone || !method;
  const changeCountry = (c: string) => {
    if ((c === "IN") !== india) setPhone(c === "IN" ? defaults.phone : "");
    setCountry(c);
  };

  useEffect(() => {
    if (state?.orderNumber) clear();
  }, [state?.orderNumber, clear]);

  if (state?.orderNumber) {
    return (
      <div className="space-y-16">
        <Steps current={3} />
        <div className="grid gap-12 border-t border-ink/15 pt-14 md:grid-cols-12">
          <div className="md:col-span-7">
            <p className="eyebrow mb-6">{t("checkout.confirmed")}</p>
            <h1 className="text-[clamp(3rem,7vw,6.5rem)] leading-[0.9]">
              {t("checkout.thanks1")} <span className="italic text-maroon">{t("checkout.thanks2")}</span>
            </h1>
          </div>
          <div className="space-y-6 md:col-span-5 md:pt-10">
            <div className="bg-paper p-6">
              <p className="eyebrow">{t("checkout.orderNo")}</p>
              <p className="mt-2 font-mono text-2xl">{state.orderNumber}</p>
            </div>
            {state.orderId && (state.pay || state.payError) && (
              <OnlinePay orderId={state.orderId} total={state.total ?? 0} start={state.pay} error={state.payError} />
            )}
            {state.upi && <UpiDetails upi={state.upi} total={state.total ?? 0} orderNumber={state.orderNumber} />}
            <ol className="space-y-3 text-sm text-muted">
              <li><span className="mr-3 font-mono text-maroon">01</span>{t("checkout.next1")}</li>
              <li><span className="mr-3 font-mono text-maroon">02</span>{t("checkout.next2")}</li>
              <li><span className="mr-3 font-mono text-maroon">03</span>{t("checkout.next3")}</li>
            </ol>
            <div className="flex flex-wrap gap-3">
              <Link href="/account" className="btn btn-primary">{t("checkout.track")}</Link>
              <Link href="/shop" className="btn btn-outline">{t("checkout.keepShopping")}</Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (ready && items.length === 0) {
    return (
      <div className="py-20 text-center">
        <h1 className="text-[clamp(3rem,6vw,5rem)] leading-[0.9]">
          {t("checkout.empty1")} <span className="italic text-maroon">{t("checkout.empty2")}</span>
        </h1>
        <Link href="/shop" className="btn btn-primary mt-10">{t("bag.explore")}</Link>
      </div>
    );
  }

  return (
    <div className="space-y-12">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <h1 className="text-[clamp(3rem,7vw,6.5rem)] leading-[0.9]">{t("bag.checkout")}</h1>
        <Steps current={2} />
      </div>

      <form action={action} className="grid gap-14 lg:grid-cols-[1fr_420px] lg:gap-20">
        <input type="hidden" name="items" value={JSON.stringify(lineItems)} />
        {coupon && <input type="hidden" name="coupon" value={coupon.code} />}
        <input type="hidden" name="shipQuote" value={fee} />
        {offer && <input type="hidden" name="offerQuote" value={offer.discount} />}

        <div className="space-y-14">
          <Section n="01" title={t("checkout.secContact")}>
            <Field id="name" label={t("checkout.fullName")} icon="user" required defaultValue={defaults.name} autoComplete="name" />
            {india ? (
              <Field key="phone-in" id="phone" label={t("checkout.mobile")} icon="phone" required defaultValue={defaults.phone} inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} autoComplete="tel-national" title={t("checkout.mobileTitle")} onChange={(e) => setPhone(e.target.value.trim())} />
            ) : (
              <Field key="phone-intl" id="phone" type="tel" label={t("checkout.mobile")} icon="phone" required inputMode="tel" pattern="\+[0-9 \(\)\-]{7,22}" maxLength={24} autoComplete="tel" placeholder="+1 415 555 0100" title={t("checkout.phoneIntlTitle")} hint={t("checkout.phoneIntlHint")} onChange={(e) => setPhone(e.target.value.trim())} />
            )}
            <Field id="email" type="email" label={t("checkout.email")} icon="mail" required defaultValue={defaults.email} autoComplete="email" hint={t("checkout.emailHint")} className="sm:col-span-2" />
            {india && otp.mode !== "off" && <PhoneVerify phone={phone} needed={otpNeeded} mode={otp.mode} onVerified={setPhoneOk} />}
          </Section>

          <Section n="02" title={t("checkout.secDelivery")}>
            <SelectField id="country" label={t("checkout.country")} options={shipping.countries.map((c) => ({ value: c.code, label: c.name }))} required value={country} onChange={(e) => changeCountry(e.target.value)} autoComplete="country" className="sm:col-span-2" />
            {!zone && <p className="alert-error sm:col-span-2" role="alert">{t("checkout.errCountry")}</p>}
            <TextAreaField id="address" label={t("checkout.address")} icon="home" rows={2} required minLength={8} maxLength={300} autoComplete="street-address" className="sm:col-span-2" />
            <Field id="city" label={t("checkout.city")} icon="city" required autoComplete="address-level2" />
            {india ? (
              <>
                <Field key="pin-in" id="pincode" label={t("checkout.pincode")} icon="pin" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="postal-code" title={t("checkout.pincodeTitle")} />
                <SelectField key="state-in" id="state" label={t("checkout.state")} options={STATES.map((s) => ({ value: s, label: t(`state.${s}`, s) }))} required defaultValue="Gujarat" autoComplete="address-level1" className="sm:col-span-2" />
              </>
            ) : (
              <>
                <Field key="pin-intl" id="pincode" label={t("checkout.postcode")} icon="pin" required pattern="[A-Za-z0-9][A-Za-z0-9 \-]{1,10}" maxLength={11} autoComplete="postal-code" title={t("checkout.postcodeTitle")} />
                <Field key="state-intl" id="state" label={t("checkout.region")} icon="city" maxLength={60} autoComplete="address-level1" className="sm:col-span-2" />
              </>
            )}
            <Field id="notes" label={t("checkout.notes")} icon="note" maxLength={300} className="sm:col-span-2" />
          </Section>

          <Section n="03" title={t("checkout.secPayment")}>
            {methods.map((value) => [value, t(`checkout.${value.toLowerCase()}`), t(`checkout.${value.toLowerCase()}Desc`)] as const).map(([value, title, desc]) => (
              <label
                key={value}
                className="group relative flex cursor-pointer gap-4 border border-line bg-paper p-5 transition-colors hover:border-ink/40 has-checked:border-ink has-checked:bg-ivory sm:col-span-2"
              >
                <input type="radio" name="paymentMethod" value={value} checked={method === value} onChange={() => setMethod(value)} className="peer sr-only" />
                <span className="mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-ink/40 peer-checked:border-maroon peer-focus-visible:outline peer-focus-visible:outline-marigold" aria-hidden>
                  <span className="h-2 w-2 scale-0 rounded-full bg-maroon transition-transform group-has-checked:scale-100" />
                </span>
                <span>
                  <span className="block text-[15px] font-medium">{title}</span>
                  <span className="mt-0.5 block text-sm text-muted">{desc}</span>
                </span>
              </label>
            ))}
          </Section>
        </div>

        <aside className="h-fit space-y-6 bg-paper p-7 lg:sticky lg:top-28">
          <div className="flex items-baseline justify-between">
            <h2 className="text-3xl">{t("checkout.yourOrder")}</h2>
            <Link href="/cart" className="font-mono text-[10px] tracking-[0.14em] text-muted uppercase link-line">{t("checkout.editBag")}</Link>
          </div>
          <ul className="max-h-[42vh] space-y-4 overflow-y-auto border-t border-ink/15 pt-5" data-lenis-prevent>
            {items.map((i) => (
              <li key={i.productId} className="flex gap-4">
                <div className="relative h-20 w-15 shrink-0 bg-sand">
                  <div className="h-full w-full overflow-hidden"><ProductImage src={i.image} name={i.name} seed={i.slug} className="h-full w-full" /></div>
                  <span className="absolute -right-2 -top-2 grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1 font-mono text-[10px] text-ivory">{i.quantity}</span>
                </div>
                <div className="flex flex-1 items-start justify-between gap-3">
                  <span className="font-display text-lg leading-tight">{i.name}</span>
                  <span className="shrink-0 font-mono text-sm">{formatINR(i.price * i.quantity)}</span>
                </div>
              </li>
            ))}
          </ul>
          <div className="space-y-2.5 border-t border-ink/15 pt-5 text-sm">
            <div className="flex justify-between"><span className="text-muted">{t("bag.subtotal")}</span><span className="font-mono">{formatINR(subtotal)}</span></div>
            {offerOff > 0 && (
              <div className="flex justify-between gap-3"><span className="text-muted">{t("checkout.offerLine", { name: offer?.label ?? "" })}</span><span className="shrink-0 font-mono text-teal">−{formatINR(offerOff)}</span></div>
            )}
            {discount > 0 && (
              <div className="flex justify-between"><span className="text-muted">{t("checkout.couponLine", { code: coupon?.code ?? "" })}</span><span className="font-mono text-teal">−{formatINR(discount)}</span></div>
            )}
            <div className="flex justify-between">
              <span className="text-muted">{t("cart.shipping")}</span>
              {!zone ? <span className="text-muted">—</span> : fee === 0 ? <span className="font-mono text-teal">{t("cart.free")}</span> : <span className="font-mono">{formatINR(fee)}</span>}
            </div>
            {zone && <p className="text-xs text-muted">{t("checkout.shipDays", { min: zone.minDays, max: zone.maxDays })}</p>}
            {zone && fee > 0 && zone.freeAbove !== null && (
              <p className="text-xs text-teal">{t("checkout.shipFreeMore", { amt: formatINR(zone.freeAbove - subtotal) })}</p>
            )}
          </div>
          <div className="border-t border-ink/15 pt-5">
            <CouponBox items={lineItems} applied={coupon} onApply={setCoupon} offers={offers} />
          </div>
          <div className="flex items-baseline justify-between border-t border-ink/15 pt-5">
            <span className="text-lg">{t("cart.total")}</span>
            <span className="font-mono text-2xl">
              {formatINR(total)}
              {cur !== "INR" && <span className="ml-2 text-sm text-muted">{approx(total).trim()}</span>}
            </span>
          </div>
          {cur !== "INR" && <p className="-mt-3 text-right text-xs text-muted">{t("bag.inrNote")}</p>}
          {discount + offerOff > 0 && <p className="-mt-3 text-right text-xs text-teal">{t("checkout.youSave", { amt: formatINR(discount + offerOff) })}</p>}
          {state?.error && <p className="alert-error" role="alert">{state.error}</p>}
          {otpNeeded && !phoneOk && <p className="text-sm text-maroon">{t("otp.needed")}</p>}
          <button className="btn btn-primary w-full" disabled={pending || !ready || blocked}>
            {pending ? t("checkout.placing") : t("checkout.place", { amt: formatINR(total) + approx(total) })}
          </button>
          <ul className="grid grid-cols-3 gap-2 border-t border-ink/10 pt-5 text-center font-mono text-[9px] tracking-[0.12em] text-muted uppercase">
            <li>{t("checkout.trust1a")}<br />{t("checkout.trust1b")}</li>
            <li>{t("checkout.trust2a")}<br />{t("checkout.trust2b")}</li>
            <li>{t("checkout.trust3a")}<br />{t("checkout.trust3b")}</li>
          </ul>
        </aside>
      </form>
    </div>
  );
}
