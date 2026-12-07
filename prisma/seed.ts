import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { ensureRoles } from "./roles";
import { ensureShippingZones } from "../lib/shipping-zones";

const prisma = new PrismaClient();

const categories = [
  { name: "Patola Sarees", slug: "patola-sarees", sortOrder: 1, description: "Single and Double Ikat silk sarees from Patan and Rajkot, dyed thread by thread before weaving." },
  { name: "Patola Dupattas", slug: "patola-dupattas", sortOrder: 2, description: "Lightweight silk dupattas in Rajkot single ikat and Patan double ikat." },
  { name: "Bandhani", slug: "bandhani", sortOrder: 3, description: "Hand-tied Bandhani sarees and dupattas in Gajji silk, Kota Doria and Chanderi." },
  { name: "Shawls", slug: "shawls", sortOrder: 4, description: "Patola-weave woollen shawls and Kutchi shawls with mirror work." },
  { name: "Fabrics", slug: "fabrics", sortOrder: 5, description: "Patola dress materials, lehenga fabric and running yardage." },
];

type Seed = [name: string, cat: string, weave: string, price: number, compare: number | null, stock: number, color: string, featured: boolean];
const products: Seed[] = [
  ["Navratna Double Ikat Patan Patola Saree", "patola-sarees", "Double Ikat", 185000, null, 1, "Red, green & ivory", true],
  ["Maroon Narikunj Single Ikat Rajkot Patola Saree", "patola-sarees", "Single Ikat", 18500, 22000, 4, "Maroon & gold", true],
  ["Peacock Blue Paan Bhat Single Ikat Saree", "patola-sarees", "Single Ikat", 21500, null, 3, "Peacock blue & pink", true],
  ["Mustard Chhabdi Bhat Semi Double Ikat Saree", "patola-sarees", "Semi Double Ikat", 38500, 44500, 2, "Mustard & black", false],
  ["Rani Pink Rajkot Patola Dupatta", "patola-dupattas", "Single Ikat", 6200, 7400, 8, "Rani pink & green", true],
  ["Black & Red Double Ikat Patola Dupatta", "patola-dupattas", "Double Ikat", 48500, null, 1, "Black, red & white", true],
  ["Teal Elephant Motif Single Ikat Dupatta", "patola-dupattas", "Single Ikat", 9800, null, 6, "Teal & ivory", false],
  ["Red Gajji Silk Bandhani Saree", "bandhani", "Bandhani", 12500, 14800, 5, "Red & green", true],
  ["Kota Doria Bandhani Dupatta, Marigold", "bandhani", "Bandhani", 3400, null, 12, "Marigold yellow", false],
  ["Patola Weave Woollen Shawl, Indigo", "shawls", "Single Ikat", 7800, 8900, 7, "Indigo & mustard", true],
  ["Kutchi Mirror Work Woollen Shawl", "shawls", "Kutchi Weave", 4900, null, 0, "Black & multicolour", false],
  ["Single Ikat Patola Dress Material, Mehendi", "fabrics", "Single Ikat", 8900, null, 9, "Mehendi green & saffron", false],
];

const description = (name: string, weave: string) =>
  `${name}, handwoven on a traditional pit loom in Gujarat.\n\n` +
  (weave === "Double Ikat"
    ? "Both the warp and the weft threads are resist-dyed before weaving, so the pattern is identical on both sides. A single piece takes a weaving family several months."
    : weave === "Bandhani"
      ? "Thousands of tiny knots are tied by hand before dyeing to create the dotted Bandhani pattern."
      : "The weft threads are resist-dyed in precise sections before weaving, creating the signature softly blurred ikat edge.") +
  "\n\nComes with a blouse piece where applicable. Dry clean only.";

function cuidish() {
  return randomBytes(3).toString("hex").toUpperCase();
}

async function main() {
  const email = process.env.ADMIN_EMAIL?.toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password || password.length < 12) throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD (12+ chars) in .env");

  await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, name: "Store Admin", role: "ADMIN", passwordHash: await bcrypt.hash(password, 12) },
  });
  console.log(`✓ admin: ${email}`);
  const roles = await ensureRoles(prisma);
  console.log(`✓ ${roles.roles} staff roles (admin account is Super Admin)`);
  const zones = await ensureShippingZones(prisma);
  if (zones) console.log(`✓ ${zones} shipping zones (only India is switched on)`);

  const catIds: Record<string, string> = {};
  for (const c of categories) {
    const row = await prisma.category.upsert({ where: { slug: c.slug }, update: {}, create: c });
    catIds[c.slug] = row.id;
  }
  console.log(`✓ ${categories.length} categories`);

  const created = [];
  for (const [i, [name, cat, weave, price, compare, stock, color, featured]] of products.entries()) {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const p = await prisma.product.upsert({
      where: { slug },
      update: {},
      create: {
        name, slug, sku: `GP-${String(i + 1).padStart(3, "0")}`, description: description(name, weave),
        price, compareAtPrice: compare, stock, weave, color, featured,
        fabric: cat === "shawls" ? "Merino wool" : cat === "bandhani" ? "Gajji silk" : "Pure mulberry silk",
        categoryId: catIds[cat],
      },
    });
    created.push(p);
  }
  console.log(`✓ ${products.length} products`);

  // Demo customer + orders so the dashboard has data. Remove before going live.
  if ((await prisma.order.count()) === 0) {
    const demo = await prisma.user.upsert({
      where: { email: "demo.customer@example.com" },
      update: {},
      create: { email: "demo.customer@example.com", name: "Demo Customer", passwordHash: await bcrypt.hash(randomBytes(16).toString("hex"), 12) },
    });
    const statuses = ["DELIVERED", "DELIVERED", "SHIPPED", "CONFIRMED", "PENDING", "CANCELLED"];
    const cities = [["Ahmedabad", "Gujarat"], ["Mumbai", "Maharashtra"], ["Bengaluru", "Karnataka"], ["Delhi", "Delhi"], ["Surat", "Gujarat"]];
    const affordable = created.filter((p) => p.price < 60000);
    for (let n = 0; n < 24; n++) {
      const daysAgo = Math.floor(Math.random() * 29);
      const createdAt = new Date(Date.now() - daysAgo * 86_400_000 - Math.random() * 36e6);
      const picks = [affordable[n % affordable.length], ...(n % 3 === 0 ? [affordable[(n + 4) % affordable.length]] : [])];
      const subtotal = picks.reduce((s, p) => s + p.price, 0);
      const status = statuses[n % statuses.length];
      const [city, state] = cities[n % cities.length];
      await prisma.order.create({
        data: {
          orderNumber: `GPDEMO-${cuidish()}`, userId: demo.id, email: demo.email, name: demo.name, phone: "9876543210",
          address: "12 Demo Society, Sample Road", city, state, pincode: "380001",
          subtotal, shipping: 0, total: subtotal, status,
          paymentMethod: n % 2 ? "UPI" : "COD", paymentStatus: status === "DELIVERED" ? "PAID" : "UNPAID",
          createdAt,
          items: { create: picks.map((p) => ({ productId: p.id, name: p.name, sku: p.sku, price: p.price, quantity: 1 })) },
        },
      });
    }
    console.log("✓ 24 demo orders (demo.customer@example.com)");
  }

  // Sample coupons (safe to edit or delete from Admin → Coupons).
  const in30 = new Date(Date.now() + 30 * 86_400_000);
  const coupons = [
    { code: "WELCOME10", description: "10% off your first order, up to ₹3,000", type: "PERCENT", value: 10, maxDiscount: 3000, minSubtotal: 5000, perCustomerLimit: 1, showOnProduct: true },
    { code: "PATOLA2500", description: "₹2,500 off double ikat sarees above ₹50,000", type: "FIXED", value: 2500, minSubtotal: 50000, perCustomerLimit: 1, showOnProduct: true, categoryId: catIds["patola-sarees"], endsAt: in30 },
    { code: "SORRY500", description: "Apology voucher", type: "FIXED", value: 500, minSubtotal: 0, perCustomerLimit: 1, usageLimit: 20, showOnProduct: false },
  ];
  for (const c of coupons) await prisma.coupon.upsert({ where: { code: c.code }, update: {}, create: c });
  console.log(`✓ ${coupons.length} coupons`);

  // Tracking history for demo orders that are shipped or delivered.
  const untracked = await prisma.order.findMany({ where: { orderNumber: { startsWith: "GPDEMO-" }, status: { in: ["SHIPPED", "DELIVERED"] }, trackingNumber: null } });
  const hubs = ["Patan dispatch centre", "Ahmedabad hub", "Vadodara hub", "Mumbai gateway", "Local delivery centre"];
  for (const [n, o] of untracked.entries()) {
    const shippedAt = new Date(o.createdAt.getTime() + 20 * 3_600_000);
    const steps: [string, string, number][] = [["SHIPPED", hubs[0], 0], ["IN_TRANSIT", hubs[1], 10], ["IN_TRANSIT", hubs[n % 2 ? 2 : 3], 30]];
    if (o.status === "DELIVERED") steps.push(["OUT_FOR_DELIVERY", hubs[4], 50], ["DELIVERED", o.city, 56]);
    const at = (h: number) => new Date(Math.min(Date.now() - 60_000, shippedAt.getTime() + h * 3_600_000));
    await prisma.order.update({
      where: { id: o.id },
      data: {
        courier: n % 2 ? "Blue Dart" : "Delhivery",
        trackingNumber: `DEMO${String(100000 + n * 7919).slice(0, 8)}`,
        shippedAt,
        deliveredAt: o.status === "DELIVERED" ? at(56) : null,
        shipmentEvents: { create: steps.map(([status, location, h]) => ({ status, location, occurredAt: at(h) })) },
      },
    });
  }
  if (untracked.length) console.log(`✓ tracking for ${untracked.length} demo orders`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
