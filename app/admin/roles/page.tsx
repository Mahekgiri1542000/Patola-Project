import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { parsePermissions } from "@/lib/permissions";
import { RoleForm } from "@/components/admin/TeamForms";

export const metadata = { title: "Roles" };

export default async function RolesPage() {
  await requirePermission("super");
  const roles = await prisma.adminRole.findMany({ orderBy: [{ system: "desc" }, { name: "asc" }], include: { _count: { select: { users: true } } } });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl text-maroon">Roles</h1>
        <p className="max-w-2xl text-sm text-muted">
          A role decides which parts of the admin a staff member can see and change. Create roles like “Product Keeper” or “Blog Editor”,
          then give them to people under Staff. Changes apply on their next click.
        </p>
      </div>
      <RoleForm />
      <div className="space-y-3">
        {roles.map((r) => (
          <RoleForm
            key={`${r.id}-${r.updatedAt.getTime()}`}
            role={{ id: r.id, name: r.name, description: r.description, permissions: parsePermissions(r.permissions), system: r.system, members: r._count.users }}
          />
        ))}
      </div>
    </div>
  );
}
