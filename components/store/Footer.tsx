import Link from "next/link";
import { getT } from "@/lib/prefs";
import { Logo } from "./Header";
import { BackToTop } from "./BackToTop";
import { Newsletter } from "./Newsletter";
import { storeContact } from "@/lib/contact";
import { publicPayConfig } from "@/lib/payment-gateways";
import { activeZones } from "@/lib/shipping-zones";

export async function Footer() {
  const t = await getT();
  const contact = storeContact();
  // What we accept and how we ship, from Admin → Payments and Admin → Shipping (so it's always true).
  const [pay, zones] = await Promise.all([publicPayConfig().catch(() => null), activeZones().catch(() => [])]);
  const accepts = pay
    ? ([["UPI", "foot.payUpi"], ["RAZORPAY", "foot.payCards"], ["COD", "foot.payCod"], ["LINK", "foot.payLink"]] as const)
        .filter(([m]) => pay.rules[m].enabled && (m !== "LINK" || zones.some((z) => !z.countries.includes("IN"))))
        .map(([, k]) => t(k))
    : [];
  const ships = ["Delhivery", "Blue Dart", "India Post", ...(zones.some((z) => !z.countries.includes("IN")) ? [t("foot.shipWorld")] : [])];
  const reach: [string, string, string, React.ReactNode][] = [
    ...(contact.phone ? [[t("foot.call"), contact.phone.label, contact.phone.href, <path key="p" d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />] as [string, string, string, React.ReactNode]] : []),
    ...(contact.whatsapp ? [[t("foot.whatsapp"), t("chat.whatsapp"), contact.whatsapp, <path key="w" d="M3.5 20.5 5 16a8.5 8.5 0 1 1 3.2 3.1L3.5 20.5ZM9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.6-2-1-1 .8a5 5 0 0 1-2.7-2.7l.8-1-1-2L9 8.5Z" />] as [string, string, string, React.ReactNode]] : []),
    ...(contact.instagram ? [[t("foot.instagram"), contact.instagram.label, contact.instagram.href, <g key="i"><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.2" cy="6.8" r="0.6" fill="currentColor" /></g>] as [string, string, string, React.ReactNode]] : []),
    ...(contact.email ? [[t("foot.email"), contact.email.label, contact.email.href, <><path key="e1" d="M3.5 6h17v12h-17z" /><path key="e2" d="m3.5 6 8.5 7 8.5-7" /></>] as [string, string, string, React.ReactNode]] : []),
    ...(contact.address ? [[t("foot.visit"), contact.address.label, contact.address.href, <><path key="a1" d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" /><circle key="a2" cx="12" cy="9.5" r="2.5" /></>] as [string, string, string, React.ReactNode]] : []),
  ];
  const columns: [string, [string, string][]][] = [
    [t("foot.shop"), [
      [t("cat.patola-sarees"), "/shop?category=patola-sarees"],
      [t("cat.patola-dupattas"), "/shop?category=patola-dupattas"],
      [t("cat.bandhani"), "/shop?category=bandhani"],
      [t("cat.shawls"), "/shop?category=shawls"],
      [t("nav.shopAll"), "/shop"],
    ]],
    [t("foot.account"), [
      [t("foot.orders"), "/account"],
      [t("nav.track"), "/track"],
      [t("foot.security"), "/account/security"],
      [t("foot.bag"), "/cart"],
    ]],
    [t("foot.promise"), [
      [t("foot.p1"), "/#craft"],
      [t("foot.p2"), "/policies/shipping"],
      [t("foot.p3"), "/policies/returns"],
      [t("nav.blog"), "/blog"],
    ]],
  ];

  return (
    <footer className="bg-maroon-dark text-ivory/75">
      <div className="mx-auto max-w-[1400px] px-5 md:px-8">
        {/* Newsletter + how to reach us */}
        <div className="grid gap-10 border-b border-ivory/15 py-14 md:grid-cols-[1.2fr_1fr] md:gap-16">
          <Newsletter />
          {reach.length > 0 && (
          <div>
            <h4 className="mb-4 text-[13px] font-medium tracking-[0.14em] text-ivory uppercase">{t("foot.contact")}</h4>
            {(
              <ul className="grid gap-3 sm:grid-cols-2">
                {reach.map(([label, text, href, icon]) => (
                  <li key={label}>
                    <a
                      href={href}
                      {...(href.startsWith("http") && { target: "_blank", rel: "noopener noreferrer" })}
                      className="group flex items-center gap-3 border border-ivory/15 px-4 py-3 transition-colors hover:border-ivory/50"
                    >
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-marigold">{icon}</svg>
                      <span className="min-w-0">
                        <span className="block text-[13px] tracking-[0.06em] text-ivory/60 uppercase">{label}</span>
                        <span className="block truncate text-[15px] text-ivory">{text}</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-[14px] text-ivory/60">{t("foot.hours")}</p>
          </div>
          )}
        </div>

        <div className="grid gap-12 py-16 md:grid-cols-[1.4fr_repeat(3,1fr)] md:py-20">
          <div className="space-y-5">
            <Logo className="text-ivory" />
            <p className="max-w-xs text-[15px] leading-relaxed">{t("foot.about")}</p>
          </div>

          {columns.map(([title, links]) => (
            <div key={title}>
              <h4 className="mb-5 text-[13px] font-medium tracking-[0.14em] text-ivory uppercase">{title}</h4>
              <ul className="space-y-3 text-[15px]">
                {links.map(([label, href]) => (
                  <li key={label}>
                    <Link href={href} className="transition-colors hover:text-ivory">{label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* What we accept and who delivers: plain text badges (no copied brand logos) */}
        <div className="grid gap-6 border-t border-ivory/15 py-8 text-[13px] md:grid-cols-2">
          {[[t("foot.weAccept"), accepts, <><rect key="c1" x="3" y="6" width="18" height="12" rx="2" /><path key="c2" d="M3 10h18M7 15h3" /></>], [t("foot.weShip"), ships, <><path key="s1" d="M3 6h11v10H3z" /><path key="s2" d="M14 9h4l3 3.5V16h-7" /><circle key="s3" cx="7" cy="17.5" r="1.8" /><circle key="s4" cx="17" cy="17.5" r="1.8" /></>]].map(([title, items, icon], i) =>
            (items as string[]).length ? (
              // The second group ("We ship with") lines up with the right edge, like "Back to top" below it
              <div key={title as string} className={`flex flex-wrap items-center gap-2 ${i === 1 ? "md:justify-end" : ""}`}>
                <span className="mr-1 flex items-center gap-2 tracking-[0.1em] text-ivory/60 uppercase">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="text-marigold">{icon as React.ReactNode}</svg>
                  {title as string}
                </span>
                {(items as string[]).map((x) => <span key={x} className="border border-ivory/20 px-2.5 py-1 text-ivory">{x}</span>)}
              </div>
            ) : null,
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-ivory/15 pt-6 pb-6 pr-20 text-[13px] tracking-[0.08em]"> {/* pr-20: clear of the floating chat button */}
          <p className="uppercase">© {new Date().getFullYear()} GUJ Patolas · {t("foot.made")}</p>
          <BackToTop />
        </div>
      </div>
    </footer>
  );
}
