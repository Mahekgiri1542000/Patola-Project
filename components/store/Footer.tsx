import Link from "next/link";
import { getT } from "@/lib/prefs";
import { Logo } from "./Header";
import { BackToTop } from "./BackToTop";

export async function Footer() {
  const t = await getT();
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
        <div className="grid gap-12 py-16 md:grid-cols-[1.4fr_repeat(3,1fr)] md:py-20">
          <div className="space-y-5">
            <Logo className="text-ivory" />
            <p className="max-w-xs text-sm leading-relaxed">{t("foot.about")}</p>
          </div>

          {columns.map(([title, links]) => (
            <div key={title}>
              <h4 className="mb-5 text-[11px] font-medium tracking-[0.18em] text-ivory uppercase">{title}</h4>
              <ul className="space-y-3 text-sm">
                {links.map(([label, href]) => (
                  <li key={label}>
                    <Link href={href} className="transition-colors hover:text-ivory">{label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-ivory/15 pt-6 pb-24 text-[11px] tracking-[0.12em] uppercase">
          <p>© {new Date().getFullYear()} GUJ Patolas · {t("foot.made")}</p>
          <BackToTop />
        </div>
      </div>
    </footer>
  );
}
