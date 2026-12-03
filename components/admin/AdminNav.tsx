"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/admin", "Dashboard"],
  ["/admin/orders", "Orders"],
  ["/admin/coupons", "Coupons"],
  ["/admin/returns", "Returns"],
  ["/admin/chat", "Live chat"],
  ["/admin/languages", "Languages"],
  ["/admin/products", "Products"],
  ["/admin/categories", "Categories"],
  ["/admin/customers", "Customers"],
  ["/admin/security", "Security log"],
] as const;

export function AdminNav({ mobile = false }: { mobile?: boolean }) {
  const path = usePathname();
  const active = (href: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));
  if (mobile) {
    return (
      <nav className="flex gap-4 overflow-x-auto text-sm">
        {LINKS.map(([h, l]) => (
          <Link key={h} href={h} className={`whitespace-nowrap font-mono text-[11px] tracking-[0.12em] uppercase ${active(h) ? "text-maroon underline underline-offset-4" : "text-muted"}`}>{l}</Link>
        ))}
      </nav>
    );
  }
  return (
    <nav className="space-y-0.5 px-3 pt-4">
      {LINKS.map(([h, l]) => (
        <Link
          key={h}
          href={h}
          className={`flex items-center gap-3 px-3 py-2.5 font-mono text-[11px] tracking-[0.12em] uppercase transition-colors ${active(h) ? "bg-white/10 text-marigold" : "text-ivory/65 hover:bg-white/5 hover:text-ivory"}`}
        >
          <span className={`h-1.5 w-1.5 rotate-45 ${active(h) ? "bg-marigold" : "bg-ivory/25"}`} aria-hidden />
          {l}
        </Link>
      ))}
    </nav>
  );
}
