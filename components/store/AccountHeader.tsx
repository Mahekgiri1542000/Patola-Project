import Link from "next/link";
import { logoutAction } from "@/app/(store)/account/actions";
import { getT } from "@/lib/prefs";

// Shared header for account pages: greeting plus Orders / Security tabs.
export async function AccountHeader({ firstName, email, active }: { firstName: string; email: string; active: "orders" | "security" }) {
  const t = await getT();
  const tab = (on: boolean) =>
    `pb-3 font-mono text-[11px] tracking-[0.14em] uppercase transition-colors ${on ? "border-b border-ink text-ink" : "text-muted hover:text-ink"}`;
  return (
    <div className="mb-14 space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="eyebrow mb-5">{t("account.yourAccount")} · {email}</p>
          <h1 className="text-[clamp(3rem,7vw,6.5rem)] leading-[0.9]">
            {t("account.namaste")} <span className="italic text-maroon">{firstName}.</span>
          </h1>
        </div>
        <form action={logoutAction}>
          <button className="font-mono text-[11px] tracking-[0.14em] uppercase link-line">{t("account.signOut")} →</button>
        </form>
      </div>
      <nav className="flex gap-8 border-b border-ink/15" aria-label={t("account.nav")}>
        <Link href="/account" className={`${tab(active === "orders")} -mb-px`} aria-current={active === "orders" ? "page" : undefined}>{t("account.tab.orders")}</Link>
        <Link href="/account/security" className={`${tab(active === "security")} -mb-px`} aria-current={active === "security" ? "page" : undefined}>{t("account.tab.security")}</Link>
      </nav>
    </div>
  );
}
