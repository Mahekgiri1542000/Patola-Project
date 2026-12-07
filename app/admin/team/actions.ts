"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { parsePermissions, PERMISSION_KEYS, SUPER, type Permission } from "@/lib/permissions";
import type { AdminFormState } from "../actions";

/*
  Staff and roles. Super Admins only (requirePermission("super")): managing access is never a
  grantable permission, so a role can't be edited into giving itself more.
*/

const roleSchema = z.object({
  id: z.string().cuid().optional(),
  name: z.string().trim().min(2, "Give the role a name").max(40, "Keep the name under 40 characters"),
  description: z.string().trim().max(200).default(""),
});

export async function saveRole(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const me = await requirePermission("super");
  const parsed = roleSchema.safeParse({ id: fd.get("id") || undefined, name: fd.get("name"), description: fd.get("description") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, name, description } = parsed.data;
  // Only known section keys; "*" (everything) can't be given from this form.
  const permissions = [...new Set(fd.getAll("perm").map(String))].filter((p): p is Permission => PERMISSION_KEYS.includes(p as Permission));
  if (!permissions.length) return { error: "Tick at least one section this role can use." };

  const clash = await prisma.adminRole.findFirst({ where: { name: { equals: name }, ...(id && { NOT: { id } }) } });
  if (clash) return { error: `There's already a role called “${name}”.` };

  if (id) {
    const role = await prisma.adminRole.findUnique({ where: { id } });
    if (!role) return { error: "That role no longer exists." };
    if (role.system) return { error: "The Super Admin role can't be changed." };
    await prisma.adminRole.update({ where: { id }, data: { name, description, permissions: JSON.stringify(permissions) } });
    await audit("role.updated", { userId: me.id, detail: `${name}: ${permissions.join(", ")}` });
  } else {
    await prisma.adminRole.create({ data: { name, description, permissions: JSON.stringify(permissions) } });
    await audit("role.created", { userId: me.id, detail: `${name}: ${permissions.join(", ")}` });
  }
  revalidatePath("/admin/roles");
  revalidatePath("/admin/staff");
  return { ok: id ? `Saved. Staff with this role see the change on their next click.` : `Role “${name}” created. Give it to staff under Staff.` };
}

export async function deleteRole(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const me = await requirePermission("super");
  const id = String(fd.get("id") ?? "");
  const role = await prisma.adminRole.findUnique({ where: { id }, include: { _count: { select: { users: true } } } });
  if (!role) return { error: "That role no longer exists." };
  if (role.system) return { error: "The Super Admin role can't be deleted." };
  if (role._count.users) return { error: `${role._count.users} staff member(s) have this role. Give them another role first.` };
  await prisma.adminRole.delete({ where: { id } });
  await audit("role.deleted", { userId: me.id, detail: role.name });
  revalidatePath("/admin/roles");
  return { ok: `Role “${role.name}” deleted.` };
}

const isSuperRole = (r: { permissions: string } | null | undefined) => !!r && parsePermissions(r.permissions).includes(SUPER);

/** True if someone other than `exceptUserId` would still be a Super Admin. */
async function anotherSuperAdmin(exceptUserId: string) {
  const supers = await prisma.user.findMany({ where: { role: "ADMIN", NOT: { id: exceptUserId } }, select: { adminRole: { select: { permissions: true } } } });
  return supers.some((u) => isSuperRole(u.adminRole));
}

export async function addStaff(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const me = await requirePermission("super");
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const roleId = String(fd.get("roleId") ?? "");
  if (!z.string().email().safeParse(email).success) return { error: "Enter the email address of their account." };
  const [user, role] = await Promise.all([prisma.user.findUnique({ where: { email } }), prisma.adminRole.findUnique({ where: { id: roleId } })]);
  if (!role) return { error: "Choose a role." };
  if (!user) return { error: `No account uses ${email}. Ask them to create one at /account/register first, then add them here.` };
  if (user.role === "ADMIN") return { error: `${user.name} is already staff. Change their role in the list below.` };
  // sessionVersion + 1 signs them out everywhere: next sign-in goes through 2FA set-up before /admin opens.
  await prisma.user.update({ where: { id: user.id }, data: { role: "ADMIN", adminRoleId: role.id, sessionVersion: { increment: 1 } } });
  await audit("staff.added", { userId: me.id, detail: `${email} as ${role.name}` });
  revalidatePath("/admin/staff");
  return { ok: `${user.name} is now staff (${role.name}). They'll be asked to set up two-factor sign-in the next time they sign in.` };
}

export async function changeStaffRole(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const me = await requirePermission("super");
  const userId = String(fd.get("userId") ?? "");
  const roleId = String(fd.get("roleId") ?? "");
  if (userId === me.id) return { error: "You can't change your own role. Ask another Super Admin." };
  const [user, role] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, include: { adminRole: true } }),
    prisma.adminRole.findUnique({ where: { id: roleId } }),
  ]);
  if (!user || user.role !== "ADMIN") return { error: "That person isn't staff." };
  if (!role) return { error: "Choose a role." };
  if (user.adminRoleId === role.id) return { ok: "No change." };
  if (isSuperRole(user.adminRole) && !isSuperRole(role) && !(await anotherSuperAdmin(user.id))) return { error: "There must always be at least one Super Admin." };
  await prisma.user.update({ where: { id: user.id }, data: { adminRoleId: role.id } });
  await audit("staff.role_changed", { userId: me.id, detail: `${user.email}: ${user.adminRole?.name ?? "none"} → ${role.name}` });
  revalidatePath("/admin/staff");
  return { ok: `${user.name} is now ${role.name}.` };
}

export async function removeStaff(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const me = await requirePermission("super");
  const userId = String(fd.get("userId") ?? "");
  if (userId === me.id) return { error: "You can't remove your own access." };
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { adminRole: true } });
  if (!user || user.role !== "ADMIN") return { error: "That person isn't staff." };
  if (isSuperRole(user.adminRole) && !(await anotherSuperAdmin(user.id))) return { error: "There must always be at least one Super Admin." };
  // Back to an ordinary customer account, signed out everywhere so any open admin page stops working.
  await prisma.user.update({ where: { id: user.id }, data: { role: "CUSTOMER", adminRoleId: null, sessionVersion: { increment: 1 } } });
  await audit("staff.removed", { userId: me.id, detail: `${user.email} (${user.adminRole?.name ?? "no role"})` });
  revalidatePath("/admin/staff");
  return { ok: `${user.name} no longer has admin access. Their customer account and orders are unchanged.` };
}
