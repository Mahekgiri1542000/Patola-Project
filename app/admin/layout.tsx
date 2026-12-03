import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { logoutAction } from "@/app/(store)/account/actions";
import { AdminNav } from "@/components/admin/AdminNav";

export const metadata = { title: { default: "Admin", template: "%s · Admin · GUJ Patolas" }, robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <div className="flex min-h-screen bg-ivory">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-ink text-ivory md:flex">
        <Link href="/admin" className="flex items-center gap-2.5 border-b border-white/10 px-6 py-6">
          <svg width="22" height="22" viewBox="0 0 30 30" aria-hidden><path d="M15 1 29 15 15 29 1 15Z" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M15 7.5 22.5 15 15 22.5 7.5 15Z" fill="var(--color-marigold)" /><path d="M15 12.5 17.5 15 15 17.5 12.5 15Z" fill="currentColor" /></svg>
          <span className="font-display text-2xl leading-none">GUJ <span className="italic text-marigold">Admin</span></span>
        </Link>
        <AdminNav />
        <div className="mt-auto space-y-2 border-t border-white/10 p-5 font-mono text-[10px] tracking-[0.08em]">
          <p className="truncate opacity-70">{admin.email}</p>
          <p className="flex items-center gap-1.5 text-[#9fd8c9]">● 2FA verified session</p>
          <div className="flex gap-3 pt-2">
            <Link href="/" className="underline opacity-80 hover:opacity-100">View store</Link>
            <form action={logoutAction}><button className="underline opacity-80 hover:opacity-100">Sign out</button></form>
          </div>
        </div>
      </aside>
      <div className="flex-1 overflow-x-hidden">
        <div className="border-b border-line bg-paper px-4 py-3 md:hidden"><AdminNav mobile /></div>
        <div className="mx-auto max-w-7xl p-6 md:p-10">{children}</div>
      </div>
    </div>
  );
}
