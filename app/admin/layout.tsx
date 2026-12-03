import { cookies } from "next/headers";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AdminShell } from "@/components/admin/AdminShell";

export const metadata = { title: { default: "Admin", template: "%s · Admin · GUJ Patolas" }, robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  // Badges in the sidebar: what needs someone's attention right now.
  const [orders, returns, chats] = await Promise.all([
    prisma.order.count({ where: { status: "PENDING" } }),
    prisma.returnRequest.count({ where: { status: { in: ["REQUESTED", "APPROVED", "RECEIVED"] } } }),
    prisma.chatThread.count({ where: { status: { not: "CLOSED" }, unreadAdmin: { gt: 0 } } }),
  ]);
  // Same name as NAV_COOKIE in AdminShell (a client file, so its constant can't be read here).
  const collapsed = (await cookies()).get("gp_admin_nav")?.value === "1";

  return (
    <AdminShell admin={{ name: admin.name, email: admin.email }} counts={{ orders, returns, chats }} collapsed={collapsed}>
      {children}
    </AdminShell>
  );
}
