"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { CartButton } from "@/components/cart/CartButton";
import { getLenis } from "@/components/motion/MotionRoot";
import { ProductImage } from "@/components/PatolaArt";
import { PriceBound, usePrefs } from "@/components/prefs/PrefsProvider";
import type { DictKey } from "@/lib/i18n";
import { LocaleSwitcher } from "@/components/prefs/LocaleSwitcher";
import { HeartIcon, useWishlist } from "./Wishlist";

type MenuCategory = {
  name: string;
  description: string;
  slug: string;
  weaves: string[];
  featured: { name: string; slug: string; price: number; image?: string }[];
};

type Props = {
  categories: MenuCategory[];
  user: { firstName: string; isAdmin: boolean } | null;
  logo: React.ReactNode;
};

const ANNOUNCEMENTS: DictKey[] = ["ann.ship", "ann.dispatch", "ann.silk", "ann.returns"];

function IconButton({ label, children, ...rest }: { label: string; children: React.ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} className="grid h-10 w-10 place-items-center transition-colors hover:text-maroon" {...rest}>
      {children}
    </button>
  );
}

const svg = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

export function HeaderShell({ categories, user, logo }: Props) {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const { t, money } = usePrefs();
  const { list: wish } = useWishlist();
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [msg, setMsg] = useState(0);
  const [mega, setMega] = useState<string | null>(null);
  const megaTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const panel = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const activeCategory = pathname === "/shop" ? params.get("category") : null;
  const catName = (c: { name: string }) => c.name; // already localized on the server

  // Small delays stop the dropdown flickering as the pointer crosses between items.
  const enter = (slug: string) => {
    clearTimeout(megaTimer.current);
    megaTimer.current = setTimeout(() => setMega(slug), 90);
  };
  const leave = () => {
    clearTimeout(megaTimer.current);
    megaTimer.current = setTimeout(() => setMega(null), 160);
  };

  // Rotate the announcement every few seconds
  useEffect(() => {
    const id = setInterval(() => setMsg((m) => (m + 1) % ANNOUNCEMENTS.length), 4500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(scrollY > 8);
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMenu(false);
    setSearch(false);
    setMega(null);
  }, [pathname, params]);

  // Full-screen menu (phones and tablets)
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    const lenis = getLenis();
    if (menu) {
      lenis?.stop();
      document.body.style.overflow = "hidden";
      gsap.timeline()
        .set(el, { visibility: "visible" })
        .fromTo(el, { clipPath: "inset(0% 0% 100% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.8, ease: "expo.inOut" })
        .fromTo(el.querySelectorAll("[data-menu-item]"), { yPercent: 110 }, { yPercent: 0, duration: 0.9, ease: "expo.out", stagger: 0.05 }, 0.3);
    } else {
      lenis?.start();
      document.body.style.overflow = "";
      gsap.to(el, { clipPath: "inset(0% 0% 100% 0%)", duration: 0.6, ease: "expo.inOut", onComplete: () => gsap.set(el, { visibility: "hidden" }) });
    }
  }, [menu]);

  useEffect(() => {
    if (search) searchInput.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSearch(false);
        setMenu(false);
        setMega(null);
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [search]);

  const navLink = (active: boolean) =>
    `relative whitespace-nowrap py-2 text-[13px] tracking-[0.08em] uppercase transition-colors hover:text-maroon after:absolute after:inset-x-0 after:-bottom-0.5 after:h-px after:origin-left after:bg-maroon after:transition-transform after:duration-500 ${
      active ? "text-maroon after:scale-x-100" : "after:scale-x-0 hover:after:scale-x-100"
    }`;

  const priceBands: [string, React.ReactNode][] = [
    ["u10", <PriceBound key="u" inr={10000} kind="under" />],
    ["10-25", `${money(10000)} – ${money(25000)}`],
    ["25-60", `${money(25000)} – ${money(60000)}`],
    ["60p", <PriceBound key="a" inr={60000} kind="above" />],
  ];

  return (
    <>
      {/* Announcement bar */}
      <div className="bg-maroon text-ivory">
        <div className="mx-auto flex h-9 max-w-[1400px] items-center justify-center gap-6 px-5">
          <button type="button" className="opacity-70 hover:opacity-100" aria-label={t("nav.prevMsg")} onClick={() => setMsg((m) => (m - 1 + ANNOUNCEMENTS.length) % ANNOUNCEMENTS.length)}>‹</button>
          <p className="w-80 text-center text-[13px] tracking-[0.1em] uppercase" aria-live="polite">
            <span key={msg} className="inline-block animate-[fade-up_0.6s_var(--ease-out-expo)]">{t(ANNOUNCEMENTS[msg])}</span>
          </p>
          <button type="button" className="opacity-70 hover:opacity-100" aria-label={t("nav.nextMsg")} onClick={() => setMsg((m) => (m + 1) % ANNOUNCEMENTS.length)}>›</button>
        </div>
      </div>

      <header className={`sticky top-0 z-50 border-b bg-ivory/95 backdrop-blur-md transition-[border-color,box-shadow] duration-300 ${scrolled || mega ? "border-line shadow-[0_6px_24px_-12px_rgb(23_18_15/0.18)]" : "border-transparent"}`}>
        <div className="relative mx-auto grid h-[76px] max-w-[1400px] grid-cols-[1fr_auto_1fr] items-center gap-6 px-5 md:px-8 lg:grid-cols-[auto_1fr_auto]">
          {/* Phone: menu button */}
          <div className="lg:hidden">
            <IconButton label={menu ? t("nav.closeMenu") : t("nav.menu")} aria-expanded={menu} aria-controls="site-menu" onClick={() => setMenu((m) => !m)}>
              <svg {...svg}>{menu ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}</svg>
            </IconButton>
          </div>

          <div className="shrink-0 justify-self-center whitespace-nowrap text-maroon lg:justify-self-start">{logo}</div>

          <nav className="hidden h-full items-stretch justify-center gap-5 lg:flex xl:gap-7" aria-label={t("nav.main")}>
            {categories.map((c) => {
              const on = mega === c.slug;
              const tab = on ? 0 : -1;
              return (
                <div key={c.slug} className="flex items-center" onMouseEnter={() => enter(c.slug)} onMouseLeave={leave} onFocus={() => setMega(c.slug)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && leave()}>
                  <Link href={`/shop?category=${c.slug}`} className={navLink(activeCategory === c.slug || on)} aria-expanded={on}>
                    {catName(c)}
                  </Link>

                  {/* Dropdown */}
                  <div
                    className={`absolute inset-x-0 top-full border-y border-line bg-ivory shadow-[0_24px_40px_-28px_rgb(23_18_15/0.35)] transition-[opacity,clip-path,visibility] duration-500 ease-[var(--ease-out-expo)] ${
                      on ? "visible opacity-100 [clip-path:inset(0_0_0_0)]" : "invisible opacity-0 [clip-path:inset(0_0_100%_0)]"
                    }`}
                    onMouseEnter={() => enter(c.slug)}
                    onMouseLeave={leave}
                  >
                    <div className="mx-auto grid max-w-[1400px] grid-cols-[1.1fr_0.9fr_0.9fr_1.6fr] gap-10 px-8 py-10">
                      <div className="border-r border-line pr-10">
                        <p className="font-display text-4xl leading-none text-maroon">{catName(c)}</p>
                        <p className="mt-4 text-sm leading-relaxed text-muted">{c.description}</p>
                        <Link href={`/shop?category=${c.slug}`} className="btn btn-primary btn-sm mt-6" tabIndex={tab}>
                          {t("mega.viewAll")}
                        </Link>
                      </div>
                      <div>
                        <p className="eyebrow mb-4">{t("mega.byPrice")}</p>
                        <ul className="space-y-2.5 text-[14px]">
                          {priceBands.map(([key, label]) => (
                            <li key={key}>
                              <Link href={`/shop?category=${c.slug}&price=${key}`} className="transition-colors hover:text-maroon" tabIndex={tab}>{label}</Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="eyebrow mb-4">{t("mega.byWeave")}</p>
                        <ul className="space-y-2.5 text-[14px]">
                          {c.weaves.map((w) => (
                            <li key={w}>
                              <Link href={`/shop?category=${c.slug}&weave=${encodeURIComponent(w)}`} className="transition-colors hover:text-maroon" tabIndex={tab}>{t(`weave.${w}`, w)}</Link>
                            </li>
                          ))}
                          <li className="pt-2">
                            <Link href="/track" className="text-maroon underline-offset-4 hover:underline" tabIndex={tab}>{t("nav.track")} →</Link>
                          </li>
                        </ul>
                      </div>
                      <div>
                        <p className="eyebrow mb-4">{t("mega.featured")}</p>
                        <ul className="grid grid-cols-2 gap-5">
                          {c.featured.map((p) => (
                            <li key={p.slug}>
                              <Link href={`/product/${p.slug}`} className="group/f block" tabIndex={tab}>
                                <span className="block aspect-[4/5] overflow-hidden bg-sand">
                                  <ProductImage src={p.image} name={p.name} seed={p.slug} className="h-full w-full transition-transform duration-700 group-hover/f:scale-105" />
                                </span>
                                <span className="mt-2.5 line-clamp-1 block text-[13px] text-maroon">{p.name}</span>
                                <span className="block text-[12.5px] text-muted">{money(p.price)}</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            <div className="flex items-center">
              <Link href="/shop" className={navLink(pathname === "/shop" && !activeCategory)}>{t("nav.shopAll")}</Link>
            </div>
            <div className="flex items-center">
              <Link href="/blog" className={navLink(pathname.startsWith("/blog"))}>{t("nav.blog")}</Link>
            </div>
          </nav>

          <div className="flex items-center justify-end gap-1">
            <LocaleSwitcher variant="header" />
            <IconButton label={t("nav.search")} aria-expanded={search} onClick={() => setSearch((s) => !s)}>
              <svg {...svg}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            </IconButton>
            {user?.isAdmin && (
              <Link href="/admin" className="hidden px-2 text-[13px] tracking-[0.08em] text-teal uppercase hover:underline xl:inline">Admin</Link>
            )}
            <Link href="/wishlist" aria-label={wish.length ? `${t("nav.wishlist")} (${wish.length})` : t("nav.wishlist")} className="relative hidden h-10 w-10 place-items-center transition-colors hover:text-maroon sm:grid">
              <HeartIcon size={20} filled={wish.length > 0} />
              {wish.length > 0 && (
                <span className="absolute right-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-teal px-1 text-[12px] font-semibold leading-none text-ivory">{wish.length}</span>
              )}
            </Link>
            <Link href={user ? "/account" : "/account/login"} aria-label={user ? `${t("nav.account")} (${user.firstName})` : t("nav.signIn")} className="hidden h-10 w-10 place-items-center transition-colors hover:text-maroon sm:grid">
              <svg {...svg}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></svg>
            </Link>
            <CartButton />
          </div>

          {/* Search drawer */}
          <div
            className={`absolute inset-x-0 top-full border-b border-line bg-ivory transition-[clip-path] duration-500 ease-[var(--ease-out-expo)] ${
              search ? "[clip-path:inset(0_0_0_0)]" : "pointer-events-none [clip-path:inset(0_0_100%_0)]"
            }`}
          >
            <form
              role="search"
              className="mx-auto flex max-w-3xl items-center gap-4 px-5 py-6"
              onSubmit={(e) => {
                e.preventDefault();
                const q = new FormData(e.currentTarget).get("q")?.toString().trim();
                if (q) router.push(`/shop?q=${encodeURIComponent(q)}`);
              }}
            >
              <div className="field flex-1 !pt-0">
                <input ref={searchInput} id="site-search" name="q" placeholder=" " tabIndex={search ? 0 : -1} />
                <label htmlFor="site-search" className="!top-2.5">{t("nav.searchPh")}</label>
                <span className="field-line" aria-hidden />
              </div>
              <button type="submit" className="btn btn-primary" tabIndex={search ? 0 : -1}>{t("nav.search")}</button>
            </form>
          </div>
        </div>
      </header>

      {/* Full-screen menu (below lg) */}
      <div
        ref={panel}
        id="site-menu"
        className="invisible fixed inset-0 z-40 overflow-y-auto bg-ivory pt-[112px]"
        style={{ clipPath: "inset(0% 0% 100% 0%)" }}
        aria-hidden={!menu}
      >
        <nav className="mx-auto max-w-[1400px] px-5 pb-10" aria-label={t("col.eyebrow")}>
          <ul className="border-t border-line">
            {[{ name: t("nav.shopAll"), slug: "" }, ...categories].map((c) => (
              <li key={c.slug || "all"} className="overflow-hidden border-b border-line">
                <Link href={c.slug ? `/shop?category=${c.slug}` : "/shop"} className="flex items-center justify-between py-5 text-lg tracking-[0.12em] uppercase" data-menu-item tabIndex={menu ? 0 : -1}>
                  {c.slug ? catName(c) : c.name}
                  <span className="text-maroon">→</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-8 grid grid-cols-2 gap-3">
            <Link href={user ? "/account" : "/account/login"} className="btn btn-outline" tabIndex={menu ? 0 : -1}>{user ? t("nav.account") : t("nav.signIn")}</Link>
            <Link href="/cart" className="btn btn-primary" tabIndex={menu ? 0 : -1}>{t("nav.viewBag")}</Link>
            <Link href="/track" className="btn btn-outline" tabIndex={menu ? 0 : -1}>{t("nav.track")}</Link>
            <Link href="/blog" className="btn btn-outline" tabIndex={menu ? 0 : -1}>{t("nav.blog")}</Link>
            <Link href="/wishlist" className="btn btn-outline col-span-2" tabIndex={menu ? 0 : -1}>{t("nav.wishlist")}{wish.length > 0 && ` (${wish.length})`}</Link>
          </div>
          <div className="mt-6">
            <LocaleSwitcher variant="menu" />
          </div>
        </nav>
      </div>
    </>
  );
}
