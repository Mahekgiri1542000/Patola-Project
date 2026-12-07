// npm run db:roles: sets up staff roles on an existing database (see prisma/roles.ts).
import { PrismaClient } from "@prisma/client";
import { ensureRoles } from "./roles";

const prisma = new PrismaClient();
ensureRoles(prisma)
  .then((r) => console.log(`✓ ${r.roles} staff roles; ${r.promoted} existing admin account(s) made Super Admin`))
  .finally(() => prisma.$disconnect());
