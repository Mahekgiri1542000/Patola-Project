// npm run db:shipping: creates the starting shipping zones on an existing database (see lib/shipping-zones.ts).
import { PrismaClient } from "@prisma/client";
import { ensureShippingZones } from "../lib/shipping-zones";

const prisma = new PrismaClient();
ensureShippingZones(prisma)
  .then((n) => console.log(n ? `✓ ${n} shipping zones created (only India is switched on)` : "Shipping zones already set up; nothing changed"))
  .finally(() => prisma.$disconnect());
