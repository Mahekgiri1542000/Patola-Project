import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { AddStaffForm, StaffRow } from "@/components/admin/TeamForms";

export const metadata = { title: "Staff" };

const fmt = (d: Date) => d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function StaffPage() {
  const me = await requirePermission("super");
  const [staff, roles] = await Promise.all([
    prisma.user.findMany({
      where: { role: "ADMIN" },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, email: true, totpEnabled: true, lastLoginAt: true, adminRoleId: true, adminRole: { select: { name: true } } },
    }),
    prisma.adminRole.findMany({ orderBy: [{ system: "desc" }, { name: "asc" }], select: { id: true, name: true } }),
  ]);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl text-maroon">Staff</h1>
        <p className="max-w-2xl text-sm text-muted">
          People who can open the admin, and what their role lets them do. Set up roles under <Link href="/admin/roles" className="underline">Roles</Link>.
          Every staff member must use two-factor sign-in.
        </p>
      </div>
      <AddStaffForm roles={roles} />
      <ul className="card divide-y divide-line">
        {staff.map((s) => (
          <StaffRow
            key={s.id}
            roles={roles}
            s={{ id: s.id, name: s.name, email: s.email, roleId: s.adminRoleId, roleName: s.adminRole?.name ?? null, totp: s.totpEnabled, lastLogin: s.lastLoginAt ? fmt(s.lastLoginAt) : null, me: s.id === me.id }}
          />
        ))}
      </ul>
    </div>
  );
}
