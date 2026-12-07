"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { logoutAction } from "@/app/(store)/account/actions";
import { Icon, type IconName } from "./icons";
import { NotificationBell } from "./NotificationBell";
import { allowed, can, SECTIONS } from "@/lib/permissions";

export const NAV_COOKIE = "gp_admin_nav";

type Counts = { orders: number; returns: number; chats: number };
type Item = { href: string; label: string; icon: IconName; badge?: keyof Counts };

const GROUPS: { title: string; items: Item[] }[] = [
  { title: "Overview", items: [{ href: "/admin", label: "Dashboard", icon: "dashboard" }] },
  {
    title: "Sales",
    items: [
      { href: "/admin/orders", label: "Orders", icon: "orders", badge: "orders" },
      { href: "/admin/returns", label: "Returns", icon: "returns", badge: "returns" },
      { href: "/admin/coupons", label: "Coupons", icon: "coupons" },
      { href: "/admin/offers", label: "Offers", icon: "offers" },
      { href: "/admin/shipping", label: "Shipping", icon: "shipping" },
      { href: "/admin/payments", label: "Payments", icon: "payments" },
    ],
  },
  {
    title: "Catalogue",
    items: [
      { href: "/admin/products", label: "Products", icon: "products" },
      { href: "/admin/categories", label: "Categories", icon: "categories" },
    ],
  },
  {
    title: "People",
    items: [
      { href: "/admin/customers", label: "Customers", icon: "customers" },
      { href: "/admin/chat", label: "Live chat", icon: "chat", badge: "chats" },
    ],
  },
  { title: "Content", items: [{ href: "/admin/blog", label: "Blog", icon: "blog" }] },
  {
    title: "Settings",
    items: [
      { href: "/admin/messages", label: "Email & SMS", icon: "mail" },
      { href: "/admin/languages", label: "Languages", icon: "languages" },
      { href: "/admin/security", label: "Security log", icon: "security" },
    ],
  },
  {
    title: "Team",
    items: [
      { href: "/admin/staff", label: "Staff", icon: "staff" },
      { href: "/admin/roles", label: "Roles", icon: "roles" },
    ],
  },
];
const ALL = GROUPS.flatMap((g) => g.items);

/** The menu as this staff member's role allows (pages check again on the server). */
function menuFor(perms: string[]) {
  const ok = (href: string) => {
    const s = SECTIONS.find((x) => x.href === href);
    return !!s && allowed(perms, s.perm);
  };
  return GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => ok(i.href)) })).filter((g) => g.items.length);
}
const BADGE_HINT: Record<keyof Counts, string> = { orders: "pending", returns: "open", chats: "waiting" };

const isActive = (path: string, href: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));

export function AdminShell({
  admin,
  counts: initialCounts,
  collapsed: initialCollapsed,
  children,
}: {
  admin: { name: string; email: string; role: string | null; permissions: string[] };
  counts: Counts;
  collapsed: boolean;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  // Badge counts start from the server and are refreshed by the notification bell.
  const [counts, setCounts] = useState(initialCounts);

  const groups = useMemo(() => menuFor(admin.permissions), [admin.permissions]);
  const mine = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const current = useMemo(() => [...ALL].reverse().find((i) => isActive(path, i.href)) ?? mine[0] ?? ALL[0], [path, mine]);
  const isSubpage = path !== current.href;
  const initials = admin.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "A";

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${NAV_COOKIE}=${next ? "1" : "0"}; path=/admin; max-age=31536000; SameSite=Lax`;
  };

  useEffect(() => setDrawer(false), [path]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const nav = (compact: boolean) => (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Admin">
      {groups.map((g) => (
        <div key={g.title}>
          <p className={`mb-1.5 px-3 text-[10.5px] font-medium tracking-[0.12em] text-muted/80 uppercase ${compact ? "sr-only" : ""}`}>{g.title}</p>
          <ul className="space-y-0.5">
            {g.items.map((i) => {
              const on = isActive(path, i.href);
              const n = i.badge ? counts[i.badge] : 0;
              return (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    title={compact ? i.label : undefined}
                    aria-current={on ? "page" : undefined}
                    className={`adm-nav group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] transition-colors ${
                      on ? "bg-maroon text-ivory shadow-[0_6px_16px_-8px_rgb(122_26_34/0.7)]" : "text-ink/70 hover:bg-ink/[0.05] hover:text-ink"
                    } ${compact ? "justify-center px-0" : ""}`}
                  >
                    <Icon name={i.icon} className="shrink-0" />
                    {!compact && <span className="flex-1 truncate">{i.label}</span>}
                    {n > 0 && (
                      <span
                        className={`grid min-w-5 place-items-center rounded-full px-1.5 text-[10.5px] font-semibold tabular-nums ${
                          on ? "bg-ivory text-maroon" : "bg-marigold text-ink"
                        } ${compact ? "absolute -right-0.5 -top-0.5 h-4 min-w-4 px-1 text-[9px]" : "h-5"}`}
                        aria-label={`${n} ${BADGE_HINT[i.badge!]}`}
                      >
                        {n > 99 ? "99+" : n}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const userCard = (compact: boolean) => (
    <div className={`border-t border-line p-3 ${compact ? "space-y-1" : ""}`}>
      <div className={`flex items-center gap-3 rounded-xl p-2 ${compact ? "justify-center" : ""}`}>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-maroon to-marigold text-[12px] font-semibold text-ivory" title={compact ? admin.email : undefined}>
          {initials}
        </span>
        {!compact && (
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium">{admin.name}</p>
            <p className="flex items-center gap-1 text-[11px] text-[#1f6b35]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2f9a52]" aria-hidden /> {admin.role ?? "Staff"} · 2FA
            </p>
          </div>
        )}
      </div>
      <div className={`flex gap-1 ${compact ? "flex-col items-center" : ""}`}>
        <Link href="/" className="adm-ghost flex-1" title="View store">
          <Icon name="store" size={16} />{!compact && "Store"}
        </Link>
        <form action={logoutAction} className={compact ? "" : "flex-1"}>
          <button className="adm-ghost w-full" title="Sign out">
            <Icon name="logout" size={16} />{!compact && "Sign out"}
          </button>
        </form>
      </div>
    </div>
  );

  const logo = (compact: boolean) => (
    <Link href="/admin" className="flex items-center gap-2.5" aria-label="Admin home">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ink text-ivory">
        <svg width="18" height="18" viewBox="0 0 30 30" aria-hidden>
          <path d="M15 1 29 15 15 29 1 15Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M15 7.5 22.5 15 15 22.5 7.5 15Z" fill="var(--color-marigold)" />
          <path d="M15 12.5 17.5 15 15 17.5 12.5 15Z" fill="currentColor" />
        </svg>
      </span>
      {!compact && (
        <span className="leading-tight">
          <span className="block font-display text-[19px]">GUJ <span className="italic text-maroon">Patolas</span></span>
          <span className="block text-[10.5px] tracking-[0.14em] text-muted uppercase">Admin</span>
        </span>
      )}
    </Link>
  );

  return (
    <div className="admin flex min-h-screen bg-[#f5efe4]">
      {/* Desktop sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line/70 bg-paper/80 backdrop-blur transition-[width] duration-300 ease-[var(--ease-out-expo)] lg:flex ${collapsed ? "w-[76px]" : "w-[264px]"}`}
      >
        <div className={`flex h-16 items-center px-4 ${collapsed ? "justify-center" : "justify-between"}`}>
          {logo(collapsed)}
          {!collapsed && (
            <button onClick={toggle} className="adm-icon-btn" aria-label="Collapse sidebar" title="Collapse sidebar">
              <Icon name="collapse" size={17} />
            </button>
          )}
        </div>
        {collapsed && (
          <button onClick={toggle} className="adm-icon-btn mx-auto" aria-label="Expand sidebar" title="Expand sidebar">
            <Icon name="collapse" size={17} />
          </button>
        )}
        {nav(collapsed)}
        {userCard(collapsed)}
      </aside>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
          <button className="adm-fade absolute inset-0 bg-ink/40 backdrop-blur-sm" onClick={() => setDrawer(false)} aria-label="Close menu" />
          <aside className="adm-slide relative flex h-full w-[280px] flex-col bg-paper shadow-2xl">
            <div className="flex h-16 items-center justify-between px-4">
              {logo(false)}
              <button onClick={() => setDrawer(false)} className="adm-icon-btn" aria-label="Close menu"><Icon name="close" /></button>
            </div>
            {nav(false)}
            {userCard(false)}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-line/70 bg-[#f5efe4]/85 px-4 backdrop-blur-md md:px-8">
          <button onClick={() => setDrawer(true)} className="adm-icon-btn lg:hidden" aria-label="Open menu"><Icon name="menu" /></button>
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
            <Icon name={current.icon} size={16} className="hidden shrink-0 text-muted sm:block" />
            {isSubpage ? (
              <>
                <Link href={current.href} className="truncate text-muted hover:text-ink">{current.label}</Link>
                <span className="text-muted/60">/</span>
                <span className="truncate font-medium">Details</span>
              </>
            ) : (
              <span className="truncate font-medium">{current.label}</span>
            )}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <NotificationBell onCounts={setCounts} />
            <button onClick={() => setPalette(true)} className="adm-search" aria-label="Search (Ctrl K)">
              <Icon name="search" size={16} />
              <span className="hidden md:inline">Search or jump to…</span>
              <kbd className="ml-6 hidden rounded-md border border-line bg-ivory px-1.5 py-0.5 font-mono text-[10.5px] text-muted md:inline">Ctrl K</kbd>
            </button>
            <Link href="/admin/products/new" className="adm-primary hidden sm:inline-flex">
              <Icon name="plus" size={16} /> Add product
            </Link>
          </div>
        </header>

        <main className="adm-page mx-auto w-full max-w-[1400px] flex-1 p-4 md:p-8" key={path}>
          {children}
        </main>
      </div>

      {palette && <CommandPalette pages={mine} perms={admin.permissions} onClose={() => setPalette(false)} />}
    </div>
  );
}

/* ── Ctrl/Cmd + K: jump anywhere, or search orders and products ── */
function CommandPalette({ pages: allowedPages, perms, onClose }: { pages: Item[]; perms: string[]; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    const pages = allowedPages.map((i) => ({ label: i.label, hint: "Go to", href: i.href, icon: i.icon }));
    const actions = [
      can(perms, "products") && { label: "Add product", hint: "Action", href: "/admin/products/new", icon: "plus" as IconName },
      can(perms, "coupons") && { label: "New coupon", hint: "Action", href: "/admin/coupons/new", icon: "coupons" as IconName },
      can(perms, "coupons") && { label: "New offer (BOGO, bundle deal…)", hint: "Action", href: "/admin/offers/new", icon: "offers" as IconName },
      can(perms, "blog") && { label: "New blog post", hint: "Action", href: "/admin/blog/new", icon: "blog" as IconName },
      { label: "View store", hint: "Action", href: "/", icon: "store" as IconName },
    ].filter((a) => !!a);
    const list = [...pages, ...actions].filter((r) => !s || r.label.toLowerCase().includes(s));
    if (s) {
      const enc = encodeURIComponent(q.trim());
      if (can(perms, "orders")) list.push({ label: `Search orders for “${q.trim()}”`, hint: "Search", href: `/admin/orders?q=${enc}`, icon: "orders" });
      if (can(perms, "products")) list.push({ label: `Search products for “${q.trim()}”`, hint: "Search", href: `/admin/products?q=${enc}`, icon: "products" });
    }
    return list;
  }, [q, allowedPages, perms]);

  useEffect(() => input.current?.focus(), []);
  useEffect(() => setSel(0), [q]);

  const go = useCallback(
    (href: string) => {
      onClose();
      router.push(href);
    },
    [onClose, router],
  );

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowDown") { e.preventDefault(); setSel((i) => Math.min(i + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSel((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter" && results[sel]) go(results[sel].href);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center p-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Search">
      <button className="adm-fade absolute inset-0 bg-ink/40 backdrop-blur-sm" onClick={onClose} aria-label="Close search" />
      <div className="adm-pop relative w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_30px_80px_-20px_rgb(23_18_15/0.45)]" onKeyDown={onKey}>
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Icon name="search" className="text-muted" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Type a page, an order number, a product…"
            className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted"
            role="combobox"
            aria-expanded="true"
            aria-controls="adm-palette-list"
            aria-activedescendant={results[sel] ? `adm-opt-${sel}` : undefined}
          />
          <kbd className="rounded-md border border-line px-1.5 py-0.5 font-mono text-[10.5px] text-muted">Esc</kbd>
        </div>
        <ul id="adm-palette-list" role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
          {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">Nothing found.</li>}
          {results.map((r, i) => (
            <li
              key={r.href + r.label}
              id={`adm-opt-${i}`}
              role="option"
              aria-selected={i === sel}
              onMouseEnter={() => setSel(i)}
              onClick={() => go(r.href)}
              className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${i === sel ? "bg-maroon text-ivory" : "text-ink/80"}`}
            >
              <Icon name={r.icon} size={16} />
              <span className="flex-1 truncate">{r.label}</span>
              <span className={`text-[11px] ${i === sel ? "text-ivory/70" : "text-muted"}`}>{r.hint}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
