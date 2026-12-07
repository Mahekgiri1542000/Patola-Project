import type { PrismaClient } from "@prisma/client";
import { STARTER_ROLES } from "../lib/permissions";

/**
 * Staff roles setup, safe to run any number of times (used by the seed and by `npm run db:roles`):
 * - creates the starter roles the first time (later deletions by a Super Admin are respected),
 * - makes sure the locked Super Admin role exists,
 * - gives every staff account that has no role yet the Super Admin role (the store owner's account
 *   from before roles existed). New staff always get a role when they're added at /admin/staff.
 */
export async function ensureRoles(prisma: PrismaClient) {
  if ((await prisma.adminRole.count()) === 0) {
    for (const r of STARTER_ROLES) {
      await prisma.adminRole.create({ data: { name: r.name, description: r.description, permissions: JSON.stringify(r.permissions), system: !!r.system } });
    }
  }
  const superRole =
    (await prisma.adminRole.findFirst({ where: { system: true } })) ??
    (await prisma.adminRole.create({ data: { name: "Super Admin", description: STARTER_ROLES[0].description, permissions: '["*"]', system: true } }));
  const { count } = await prisma.user.updateMany({ where: { role: "ADMIN", adminRoleId: null }, data: { adminRoleId: superRole.id } });
  return { roles: await prisma.adminRole.count(), promoted: count };
}
