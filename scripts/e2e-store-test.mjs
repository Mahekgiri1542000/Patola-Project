// End-to-end test of the store, the admin ("WooCommerce") flows, shipping zones, bundles, groups, offers, staff roles and the blog.
// Submits the real forms the way a browser without JavaScript does. Everything it creates is deleted at the end
// (the security log keeps its "QA" entries, as it should).
//
// Run against a dev server on :3001 with email/SMS switched off, so no real messages go out:
//   EMAIL_PROVIDER=none SMS_PROVIDER=none NEXT_DIST_DIR=.next-dev NODE_OPTIONS=--max-old-space-size=4096 node server.mjs --dev -p 3001
//   npm run test:e2e
import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";

const BASE = "http://localhost:3001";
const p = new PrismaClient();
const key = new TextEncoder().encode(process.env.AUTH_SECRET);
const stamp = Date.now().toString(36);
const results = [];
const check = (label, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
};

/* ── HTML forms ── */
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const attrs = (s) => Object.fromEntries([...s.matchAll(/([\w:$.\-]+)(?:="([^"]*)")?/g)].map((m) => [m[1], m[2] === undefined ? "" : decode(m[2])]));
const text = (s) => decode(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

function controls(chunk) {
  const fields = [];
  for (const m of chunk.matchAll(/<input\b([^>]*)>/g)) {
    const a = attrs(m[1]);
    const type = (a.type || "text").toLowerCase();
    if (!a.name || "disabled" in a || ["submit", "button", "file", "image", "reset"].includes(type)) continue;
    if ((type === "checkbox" || type === "radio") && !("checked" in a)) continue;
    fields.push([a.name, a.value ?? (type === "checkbox" ? "on" : "")]);
  }
  for (const m of chunk.matchAll(/<textarea\b([^>]*)>([\s\S]*?)<\/textarea>/g)) {
    const a = attrs(m[1]);
    if (a.name) fields.push([a.name, decode(m[2])]);
  }
  for (const m of chunk.matchAll(/<select\b([^>]*)>([\s\S]*?)<\/select>/g)) {
    const a = attrs(m[1]);
    if (!a.name) continue;
    const opts = [...m[2].matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/g)].map((o) => ({ ...attrs(o[1]), label: text(o[2]) }));
    const sel = opts.find((o) => "selected" in o) ?? opts[0];
    fields.push([a.name, sel ? (sel.value ?? sel.label) : ""]);
  }
  const buttons = [...chunk.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => ({ ...attrs(m[1]), label: text(m[2]) }));
  return { fields, buttons };
}

function parseForms(html) {
  return [...html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/g)].map((m) => {
    const a = attrs(m[1]);
    const inside = controls(m[2]);
    // Controls elsewhere on the page that belong to this form (form="id").
    if (a.id) {
      const re = new RegExp(`<(input|textarea|select|button)\\b[^>]*\\bform="${a.id}"[^>]*>(?:[\\s\\S]*?<\\/\\1>)?`, "g");
      const outside = controls([...html.matchAll(re)].map((x) => x[0]).join(""));
      inside.fields.push(...outside.fields);
      inside.buttons.push(...outside.buttons);
    }
    return { id: a.id, html: m[0], ...inside };
  });
}

const alerts = (html) => ({
  ok: [...html.matchAll(/class="alert-ok[^"]*"[^>]*>([\s\S]*?)<\/p>/g)].map((m) => text(m[1])),
  error: [...html.matchAll(/class="alert-error[^"]*"[^>]*>([\s\S]*?)<\/p>/g)].map((m) => text(m[1])),
});

async function get(path, cookie = "") {
  const res = await fetch(BASE + path, { headers: { Cookie: cookie }, redirect: "manual" });
  return { status: res.status, location: res.headers.get("location"), html: res.status === 200 ? await res.text() : "" };
}

/**
 * Loads `path`, picks the form whose HTML contains `has`, applies `set` (null removes a field), and
 * submits it with the button whose label or value matches `button` (default: the first plain submit).
 */
async function submit(path, cookie, { has, set = {}, button, formHtml } = {}) {
  const html = formHtml ?? (await get(path, cookie)).html;
  const form = parseForms(html).find((f) => (typeof has === "function" ? has(f) : f.html.includes(has)));
  if (!form) throw new Error(`No form containing ${has} on ${path}`);
  let fields = form.fields.filter(([n]) => !(n in set));
  const btn = button ? form.buttons.find((b) => b.label.includes(button) || b.value === button) : form.buttons.find((b) => !b.name?.startsWith("$ACTION") && b.type !== "button");
  if (button && !btn) throw new Error(`No button ${button} in form on ${path}`);
  // A button with its own server action (formAction): send only that action's fields.
  const ref = btn?.name?.match(/^\$ACTION_REF_(\d+)$/)?.[1];
  if (ref) fields = fields.filter(([n]) => !/^\$ACTION_(REF_|ID_)/.test(n) && !(/^\$ACTION_\d+:/.test(n) && !n.startsWith(`$ACTION_${ref}:`)));
  const fd = new FormData();
  for (const [n, v] of fields) fd.append(n, v);
  for (const [n, v] of Object.entries(set)) {
    if (v === null) continue;
    for (const x of Array.isArray(v) ? v : [v]) fd.append(n, String(x));
  }
  if (btn?.name) fd.append(btn.name, btn.value ?? "");
  const res = await fetch(BASE + path, { method: "POST", body: fd, headers: { Cookie: cookie, Origin: BASE }, redirect: "manual" });
  const out = { status: res.status, location: res.headers.get("location"), html: res.status === 200 ? await res.text() : "" };
  return { ...out, ...alerts(out.html) };
}

/* Forms that only appear after a click: same no-JS action fields as a real form, pointed at the named action. */
import { readFileSync } from "node:fs";
// Read fresh each time: pages compiled during the run add their actions to it.
const manifest = () => decodeURIComponent(readFileSync(".next-dev/server/server-reference-manifest.json", "utf8"));
const actionId = (name) => manifest().match(new RegExp(`"id":"([0-9a-f]+)","exportedName":"${name}"`))?.[1];
let template;
async function actionForm(name, hidden) {
  template ??= parseForms((await get("/admin/categories", sa)).html).find((f) => f.html.includes('id="cname"'));
  const id = actionId(name);
  if (!id) throw new Error(`No action ${name}`);
  const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  const fields = [...template.fields.filter(([n]) => n.startsWith("$ACTION")).map(([n, v]) => [n, v.replace(/"id":"[0-9a-f]+"/, `"id":"${id}"`)]), ...Object.entries(hidden)];
  return `<form data-built="${name}">${fields.map(([n, v]) => `<input type="hidden" name="${n}" value="${esc(v)}"/>`).join("")}<button>Send</button></form>`;
}

/* ── Accounts ── */
const session = async (id) => {
  const u = await p.user.findUnique({ where: { id } });
  return "gp_session=" + (await new SignJWT({ sub: u.id, role: u.role, mfa: u.role === "ADMIN", ver: u.sessionVersion }).setProtectedHeader({ alg: "HS256" }).setIssuer("guj-patolas").setIssuedAt().setExpirationTime("1h").sign(key));
};
const superRole = await p.adminRole.findFirst({ where: { system: true } });
const mkUser = (n, extra = {}) => p.user.create({ data: { email: `qa-${n}-${stamp}@example.test`, name: `QA ${n}`, passwordHash: "x", ...extra } });

for (let i = 0; i < 120; i++) {
  try { if ((await fetch(BASE + "/api/chat")).ok) break; } catch {}
  await new Promise((r) => setTimeout(r, 2000));
}

const made = { users: [], orders: [], products: [], categories: [], coupons: [], roles: [], posts: [], zones: [], offers: [] };
const SA = await mkUser("super", { role: "ADMIN", totpEnabled: true, adminRoleId: superRole.id });
const C = await mkUser("customer");
const K = await mkUser("keeper");
const E = await mkUser("editor");
const A = await mkUser("abroad");
made.users.push(SA.id, C.id, K.id, E.id, A.id);
let sa = await session(SA.id);
const cu = await session(C.id);
const ab = await session(A.id);

try {
  /* 1. Store pages */
  console.log("\n── Store pages");
  const anyProduct = await p.product.findFirst({ where: { active: true, stock: { gt: 0 } } });
  for (const path of ["/", "/shop", "/shop?category=patola-sarees&sort=price-asc&stock=1", `/product/${anyProduct.slug}`, "/blog", "/track", "/policies/returns", "/policies/shipping", "/cart", "/account/login", "/account/register"]) {
    const r = await get(path);
    check(`GET ${path}`, r.status === 200, String(r.status));
  }
  check("Header and footer link to the Journal", (await get("/")).html.includes('href="/blog"'));
  const guestCheckout = await get("/checkout");
  check("Checkout asks guests to sign in", guestCheckout.status === 307 && guestCheckout.location?.includes("/account/login"), guestCheckout.location ?? "");

  /* 2. Categories */
  console.log("\n── Categories (admin)");
  let r = await submit("/admin/categories", sa, { has: 'id="cname"', set: { name: `QA Category ${stamp}`, description: "Test", sortOrder: "99" } });
  let cat = await p.category.findFirst({ where: { name: `QA Category ${stamp}` } });
  if (cat) made.categories.push(cat.id);
  check("Create category", !!cat, r.error.join(" "));
  r = await submit("/admin/categories", sa, { has: `value="${cat.id}"`, set: { name: `QA Category ${stamp} Renamed` } });
  cat = await p.category.findUnique({ where: { id: cat.id } });
  check("Rename category", cat.name.endsWith("Renamed"), r.error.join(" ") || r.ok.join(" "));

  /* 3. Products */
  console.log("\n── Products (admin)");
  const sku = `QA-${stamp}`.toUpperCase();
  r = await submit("/admin/products/new", sa, {
    has: 'name="sku"',
    set: { name: `QA Patola Saree ${stamp}`, sku, price: "20000", compareAtPrice: "25000", stock: "5", categoryId: cat.id, weave: "Single Ikat", fabric: "Silk", color: "Red & gold", description: "A test saree used by the automated store test. It will be deleted.", active: "on" },
  });
  let prod = await p.product.findFirst({ where: { sku } });
  if (prod) made.products.push(prod.id);
  check("Create product", !!prod, r.error.join(" ") || `${r.status} ${r.location ?? ""}`);
  check("Product page is live", (await get(`/product/${prod.slug}`)).status === 200);
  check("Product appears in its category", (await get(`/shop?category=${cat.slug}`)).html.includes(prod.name));
  r = await submit(`/admin/products/${prod.id}`, sa, { has: 'name="sku"', set: { price: "18000" } });
  prod = await p.product.findUnique({ where: { id: prod.id } });
  check("Edit product price", prod.price === 18000, r.error.join(" ") || String(prod.price));
  check("Product shows 28% off", (await get(`/product/${prod.slug}`)).html.includes("28"));
  r = await submit(`/admin/products?q=${encodeURIComponent(sku)}`, sa, { has: (f) => f.html.includes(prod.id) && f.html.includes('name="stock"'), set: { stock: "6" } });
  prod = await p.product.findUnique({ where: { id: prod.id } });
  check("Quick stock update", prod.stock === 6, `stock ${prod.stock}`);

  /* 4. Coupons */
  console.log("\n── Coupons (admin)");
  const code = `QA${stamp}`.toUpperCase().slice(0, 20);
  r = await submit("/admin/coupons/new", sa, { has: 'name="code"', set: { code, type: "PERCENT", value: "10", minSubtotal: "1000", maxDiscount: "", usageLimit: "5", perCustomerLimit: "1", description: "QA test", active: "on", showOnProduct: null } });
  let coupon = await p.coupon.findUnique({ where: { code } });
  if (coupon) made.coupons.push(coupon.id);
  check("Create coupon", !!coupon, r.error.join(" ") || `${r.status}`);

  /* 5. Checkout */
  console.log("\n── Customer checkout");
  r = await submit("/checkout", cu, {
    has: 'name="items"',
    set: { items: JSON.stringify([{ productId: prod.id, quantity: 2 }]), coupon: code, name: "QA Customer", phone: "9876543210", email: C.email, address: "12 Test Street, Pol area", city: "Patan", state: "Gujarat", pincode: "384265", paymentMethod: "UPI" },
  });
  let order = await p.order.findFirst({ where: { userId: C.id }, include: { items: true } });
  if (order) made.orders.push(order.id);
  check("Place order", !!order, r.error.join(" ") || `${r.status} ${r.location ?? ""}`);
  check("Order total: 2 × ₹18,000, 10% coupon", order?.subtotal === 36000 && order?.discount === 3600 && order?.total === 32400 + order.shipping, order && `${order.subtotal} − ${order.discount} + ${order.shipping} = ${order.total}`);
  prod = await p.product.findUnique({ where: { id: prod.id } });
  check("Stock reduced by 2", prod.stock === 4, `stock ${prod.stock}`);
  coupon = await p.coupon.findUnique({ where: { code } });
  check("Coupon use counted", coupon.usedCount === 1, `used ${coupon.usedCount}`);
  check("Customer sees the order", (await get(`/account/orders/${order.id}`, cu)).html.includes(order.orderNumber));
  r = await submit("/checkout", cu, { has: 'name="items"', set: { items: JSON.stringify([{ productId: prod.id, quantity: 1 }]), coupon: code, name: "QA Customer", phone: "9876543210", email: C.email, address: "12 Test Street, Pol area", city: "Patan", state: "Gujarat", pincode: "384265", paymentMethod: "UPI" } });
  check("Coupon refused on a second use (1 per customer)", (await p.order.count({ where: { userId: C.id } })) === 1, r.error.join(" "));

  /* 6. Order handling */
  console.log("\n── Order handling (admin)");
  r = await submit(`/admin/orders/${order.id}`, sa, { has: 'name="paymentStatus"', set: { status: "CONFIRMED", paymentStatus: "PAID" } });
  order = await p.order.findUnique({ where: { id: order.id } });
  check("Confirm order and mark paid", order.status === "CONFIRMED" && order.paymentStatus === "PAID", `${order.status}/${order.paymentStatus} ${r.error.join(" ")}`);
  r = await submit(`/admin/orders/${order.id}`, sa, { has: 'name="trackingNumber"', set: { courier: "Delhivery", trackingNumber: `QA${stamp}`, trackingUrl: "" } });
  order = await p.order.findUnique({ where: { id: order.id } });
  check("Add shipment and tracking number", order.trackingNumber === `QA${stamp}`, r.error.join(" "));
  r = await submit(`/admin/orders/${order.id}`, sa, { has: 'name="location"', set: { status: "DELIVERED", location: "Patan", note: "Handed to customer", occurredAt: "" } });
  order = await p.order.findUnique({ where: { id: order.id }, include: { shipmentEvents: true } });
  check("Tracking event 'delivered' completes the order", order.status === "DELIVERED" && !!order.deliveredAt, `${order.status} events=${order.shipmentEvents.length} ${r.error.join(" ")}`);
  check("Customer sees the tracking timeline", (await get(`/account/orders/${order.id}`, cu)).html.includes("Patan"));

  /* 7. Return and refund */
  console.log("\n── Return and refund");
  // The return form opens on a click (client state), so build it: the same no-JS action fields as any
  // other form, pointed at the requestReturn action, with the customer's answers.
  check("Order page offers a return (within 7 days of delivery)", (await get(`/account/orders/${order.id}`, cu)).html.includes("return"));
  r = await submit(`/account/orders/${order.id}`, cu, { formHtml: await actionForm("requestReturn", { orderId: order.id }), has: "requestReturn", set: { type: "RETURN", reason: "Colour or weave differs from the photos", details: "QA test return" } });
  let rr = await p.returnRequest.findFirst({ where: { orderId: order.id } });
  check("Customer requests a return", !!rr, r.error.join(" ") || r.status);
  for (const status of ["APPROVED", "RECEIVED"]) {
    r = await submit(`/admin/returns`, sa, { has: (f) => f.html.includes(rr.id) && f.html.includes('name="status"'), set: { status } });
    rr = await p.returnRequest.findUnique({ where: { id: rr.id } });
    check(`Return → ${status}`, rr.status === status, r.error.join(" "));
  }
  r = await submit(`/admin/returns`, sa, { has: (f) => f.html.includes(rr.id) && f.html.includes('name="status"'), set: { status: "REFUNDED", refundAmount: String(order.total), refundRef: "UPI-QA-1", restock: "on" } });
  rr = await p.returnRequest.findUnique({ where: { id: rr.id } });
  prod = await p.product.findUnique({ where: { id: prod.id } });
  check("Refund recorded and items restocked", rr.status === "REFUNDED" && rr.refundAmount === order.total && prod.stock === 6, `${rr.status} ₹${rr.refundAmount} stock ${prod.stock} ${r.error.join(" ")}`);
  order = await p.order.findUnique({ where: { id: order.id } });
  check("Full refund marks the order refunded", order.paymentStatus === "REFUNDED", order.paymentStatus);
  r = await submit(`/admin/orders/${order.id}`, sa, { has: (f) => f.html.includes(rr.id) && f.html.includes('name="status"'), set: { status: "REQUESTED" } });
  check("A refunded return can't be moved back", (await p.returnRequest.findUnique({ where: { id: rr.id } })).status === "REFUNDED" && r.error.length > 0, r.error.join(" "));
  check("Customer sees the refund", (await get(`/account/orders/${order.id}`, cu)).html.includes("UPI-QA-1"));

  /* 7b. Refund edge cases (orders made directly in the database, to stay under the checkout rate limit) */
  console.log("\n── Refund edge cases");
  const fixture = (extra) =>
    p.order.create({
      data: {
        orderNumber: `QA${stamp}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`, userId: C.id, email: C.email, name: "QA Customer", phone: "9876543210",
        address: "12 Test Street, Pol area", city: "Patan", state: "Gujarat", pincode: "384265", subtotal: 18000, shipping: 0, total: 18000, paymentMethod: "UPI",
        items: { create: [{ productId: prod.id, name: prod.name, sku: prod.sku, price: 18000, quantity: 1 }] },
        ...extra,
      },
    });
  const returnFor = async (o) => {
    await submit(`/account/orders/${o.id}`, cu, { formHtml: await actionForm("requestReturn", { orderId: o.id }), has: "requestReturn", set: { type: "RETURN", reason: "Colour or weave differs from the photos", details: "QA edge case" } });
    return p.returnRequest.findFirst({ where: { orderId: o.id } });
  };
  const setReturn = (o, ret, set) => submit(`/admin/orders/${o.id}`, sa, { has: (f) => f.html.includes(ret.id) && f.html.includes('name="status"'), set });

  // Part refund
  let po = await fixture({ status: "DELIVERED", paymentStatus: "PAID", deliveredAt: new Date() });
  made.orders.push(po.id);
  let pr = await returnFor(po);
  check("Return requested on a second order", !!pr, "no request");
  r = await setReturn(po, pr, { status: "REFUNDED", refundAmount: "5000" });
  check("Can't refund before approving", (await p.returnRequest.findUnique({ where: { id: pr.id } })).status === "REQUESTED" && r.error.length > 0, r.error.join(" "));
  await setReturn(po, pr, { status: "APPROVED" });
  r = await setReturn(po, pr, { status: "REFUNDED", refundAmount: "20000" });
  check("Refund can't exceed the order total", (await p.returnRequest.findUnique({ where: { id: pr.id } })).status === "APPROVED" && r.error.some((e) => e.includes("more than")), r.error.join(" "));
  r = await setReturn(po, pr, { status: "REFUNDED", refundAmount: "5000", refundRef: "UPI-QA-PART" });
  po = await p.order.findUnique({ where: { id: po.id } });
  check("Part refund: order shows 'partly refunded'", po.paymentStatus === "PARTLY_REFUNDED", `${po.paymentStatus} ${r.error.join(" ")}`);
  r = await setReturn(po, pr, { status: "REFUNDED", refundAmount: "9000" });
  check("A done refund's amount can't be changed", (await p.returnRequest.findUnique({ where: { id: pr.id } })).refundAmount === 5000, r.error.join(" "));

  // Refund on an order that was never paid
  const uo = await fixture({ status: "DELIVERED", paymentStatus: "UNPAID", paymentMethod: "COD", deliveredAt: new Date() });
  made.orders.push(uo.id);
  const ur = await returnFor(uo);
  await setReturn(uo, ur, { status: "APPROVED" });
  r = await setReturn(uo, ur, { status: "REFUNDED", refundAmount: "18000" });
  check("No refund on an order not marked paid", (await p.returnRequest.findUnique({ where: { id: ur.id } })).status === "APPROVED" && r.error.some((e) => e.includes("isn't marked as paid")), r.error.join(" "));
  r = await setReturn(uo, ur, { status: "REJECTED", adminNote: "QA rejected" });
  check("Reject a return", (await p.returnRequest.findUnique({ where: { id: ur.id } })).status === "REJECTED", r.error.join(" "));
  r = await setReturn(uo, ur, { status: "APPROVED" });
  check("A rejected return stays rejected", (await p.returnRequest.findUnique({ where: { id: ur.id } })).status === "REJECTED", r.error.join(" "));

  // The shop cancels a paid order
  prod = await p.product.findUnique({ where: { id: prod.id } });
  const s0 = prod.stock;
  await p.product.update({ where: { id: prod.id }, data: { stock: { decrement: 1 } } }); // as checkout would have
  let co = await fixture({ status: "CONFIRMED", paymentStatus: "PAID" });
  made.orders.push(co.id);
  r = await submit(`/admin/orders/${co.id}`, sa, { has: 'name="paymentStatus"', set: { status: "CANCELLED", paymentStatus: "PAID" } });
  let cr = await p.returnRequest.findFirst({ where: { orderId: co.id } });
  check("Cancelling a paid order records the refund owed", cr?.type === "CANCEL" && cr.status === "APPROVED" && cr.refundAmount === 18000, r.error.join(" ") || JSON.stringify(cr));
  check("…and puts the stock back", (await p.product.findUnique({ where: { id: prod.id } })).stock === s0);
  check("Refund owed shows under Returns", (await get("/admin/returns", sa)).html.includes(co.orderNumber));
  r = await setReturn(co, cr, { status: "REJECTED" });
  check("A cancellation refund can't be rejected", (await p.returnRequest.findUnique({ where: { id: cr.id } })).status === "APPROVED", r.error.join(" "));
  r = await submit(`/admin/orders/${co.id}`, sa, { has: 'name="paymentStatus"', set: { status: "CONFIRMED", paymentStatus: "PAID" } });
  co = await p.order.findUnique({ where: { id: co.id } });
  cr = await p.returnRequest.findUnique({ where: { id: cr.id } });
  check("Re-opening takes the stock again and drops the refund owed", co.status === "CONFIRMED" && cr.status === "REJECTED" && (await p.product.findUnique({ where: { id: prod.id } })).stock === s0 - 1, `${co.status} ${cr.status} ${r.error.join(" ")}`);
  r = await submit(`/admin/orders/${co.id}`, sa, { has: 'name="paymentStatus"', set: { status: "CANCELLED", paymentStatus: "PAID" } });
  cr = await p.returnRequest.findFirst({ where: { orderId: co.id, status: "APPROVED" } });
  r = await setReturn(co, cr, { status: "REFUNDED", refundAmount: "18000", refundRef: "UPI-QA-CANCEL" });
  co = await p.order.findUnique({ where: { id: co.id } });
  check("Cancellation refunded in full", co.paymentStatus === "REFUNDED" && (await p.returnRequest.findUnique({ where: { id: cr.id } })).status === "REFUNDED", `${co.paymentStatus} ${r.error.join(" ")}`);
  r = await submit(`/admin/orders/${co.id}`, sa, { has: 'name="paymentStatus"', set: { status: "CONFIRMED", paymentStatus: "PAID" } });
  check("A refunded cancellation can't be re-opened", (await p.order.findUnique({ where: { id: co.id } })).status === "CANCELLED" && r.error.some((e) => e.includes("can't be re-opened")), r.error.join(" "));
  // Re-open with no stock left
  await p.product.update({ where: { id: prod.id }, data: { stock: { decrement: 1 } } });
  let zo = await fixture({ status: "CONFIRMED", paymentStatus: "UNPAID" });
  made.orders.push(zo.id);
  await submit(`/admin/orders/${zo.id}`, sa, { has: 'name="paymentStatus"', set: { status: "CANCELLED", paymentStatus: "UNPAID" } });
  check("Cancelling an unpaid order records no refund", (await p.returnRequest.count({ where: { orderId: zo.id } })) === 0);
  const keep = (await p.product.findUnique({ where: { id: prod.id } })).stock;
  await p.product.update({ where: { id: prod.id }, data: { stock: 0 } });
  r = await submit(`/admin/orders/${zo.id}`, sa, { has: 'name="paymentStatus"', set: { status: "CONFIRMED", paymentStatus: "UNPAID" } });
  zo = await p.order.findUnique({ where: { id: zo.id } });
  check("Can't re-open when the stock has gone (no negative stock)", zo.status === "CANCELLED" && (await p.product.findUnique({ where: { id: prod.id } })).stock === 0 && r.error.some((e) => e.includes("not enough stock")), `${zo.status} ${r.error.join(" ")}`);
  await p.product.update({ where: { id: prod.id }, data: { stock: keep } }); // back to where the next steps expect it

  /* 6b. Shipping zones and an order from abroad */
  console.log("\n── Shipping zones (international)");
  const shipPage = await get("/admin/shipping", sa);
  check("Shipping page opens", shipPage.status === 200 && shipPage.html.includes("Add a zone"), String(shipPage.status));
  const zoneName = `QA Zone ${stamp}`;
  r = await submit("/admin/shipping", sa, {
    has: (f) => f.html.includes('name="fee"') && !f.html.includes('name="id"'),
    set: { name: zoneName, fee: "2000", perExtraItem: "500", freeAbove: "100000", minDays: "8", maxDays: "12", sortOrder: "50", country: ["JP", "SG"], active: "on", codAllowed: null },
  });
  let zone = await p.shippingZone.findUnique({ where: { name: zoneName } });
  if (zone) made.zones.push(zone.id);
  check("Create zone (Japan, Singapore: ₹2,000 + ₹500/extra piece)", !!zone && zone.fee === 2000 && JSON.parse(zone.countries).join() === "JP,SG", r.error.join(" ") || r.status);
  r = await submit("/admin/shipping", sa, {
    has: (f) => f.html.includes('name="fee"') && !f.html.includes('name="id"'),
    set: { name: `QA Clash ${stamp}`, fee: "100", minDays: "1", maxDays: "2", country: ["JP"], active: "on" },
  });
  check("A country can't be in two zones", !(await p.shippingZone.findUnique({ where: { name: `QA Clash ${stamp}` } })) && r.error.some((e) => e.includes(zoneName)), r.error.join(" "));
  check("Checkout offers Japan", (await get("/checkout", ab)).html.includes('value="JP"'));
  prod = await p.product.findUnique({ where: { id: prod.id } });
  const stockBefore = prod.stock;
  const abroad = { items: JSON.stringify([{ productId: prod.id, quantity: 2 }]), name: "QA Abroad", phone: "+81 90 1234 5678", email: A.email, address: "1-2-3 Test Building, Chiyoda", city: "Tokyo", state: "", pincode: "100-0001", country: "JP" };
  const abroadOrders = () => p.order.count({ where: { userId: A.id } });
  r = await submit("/checkout", ab, { has: 'name="items"', set: { ...abroad, paymentMethod: "COD", shipQuote: "2500" } });
  check("Cash on delivery refused where the zone doesn't allow it", (await abroadOrders()) === 0, r.error.join(" "));
  r = await submit("/checkout", ab, { has: 'name="items"', set: { ...abroad, paymentMethod: "UPI", shipQuote: "2500" } });
  check("UPI refused outside India", (await abroadOrders()) === 0, r.error.join(" "));
  r = await submit("/checkout", ab, { has: 'name="items"', set: { ...abroad, paymentMethod: "LINK", shipQuote: "0" } });
  check("Out-of-date delivery charge refused", (await abroadOrders()) === 0 && r.error.some((e) => e.includes("changed")), r.error.join(" "));
  r = await submit("/checkout", ab, { has: 'name="items"', set: { ...abroad, paymentMethod: "LINK", shipQuote: "2500" } });
  const intl = await p.order.findFirst({ where: { userId: A.id } });
  if (intl) made.orders.push(intl.id);
  check("Order from Japan placed (payment link)", !!intl && intl.paymentMethod === "LINK", r.error.join(" ") || r.status);
  check("Charge: ₹2,000 + ₹500 for the 2nd piece", intl?.shipping === 2500 && intl.total === intl.subtotal + 2500, intl && `${intl.subtotal} + ${intl.shipping} = ${intl.total}`);
  check("Order keeps country, zone and international phone", intl?.country === "JP" && intl.shippingZone === zoneName && intl.phone === "+819012345678", intl && `${intl.country} ${intl.shippingZone} ${intl.phone}`);
  check("Stock reduced for the order abroad", (await p.product.findUnique({ where: { id: prod.id } })).stock === stockBefore - 2);
  const adminView = (await get(`/admin/orders/${intl.id}`, sa)).html;
  check("Admin order shows Japan and the payment-link note", adminView.includes("Japan") && adminView.includes("Payment link") && adminView.includes("send the customer a secure payment link"));
  check("Customer order page shows Japan", (await get(`/account/orders/${intl.id}`, ab)).html.includes("Japan"));
  await new Promise((res) => setTimeout(res, 2500)); // notifications go out after the response
  const texts = await p.messageLog.count({ where: { orderId: intl.id, channel: "SMS", template: { startsWith: "order." } } });
  const mails = await p.messageLog.count({ where: { orderId: intl.id, channel: "EMAIL", to: A.email } });
  check("Customer abroad gets email, no SMS", texts === 0 && mails === 1, `sms ${texts}, email ${mails}`);
  r = await submit("/admin/shipping", sa, { formHtml: await actionForm("saveZone", { id: zone.id, name: zoneName, fee: "3000", perExtraItem: "0", freeAbove: "", minDays: "9", maxDays: "14", sortOrder: "50", country: "JP", active: "on" }), has: "saveZone" });
  zone = await p.shippingZone.findUnique({ where: { id: zone.id } });
  check("Edit zone: new charge, Singapore removed, no free threshold", zone.fee === 3000 && zone.countries === '["JP"]' && zone.freeAbove === null, r.error.join(" ") || JSON.stringify(zone));
  r = await submit("/admin/shipping", sa, { has: (f) => f.html.includes(zone.id) && f.html.includes("Switch off"), button: "Switch off" });
  zone = await p.shippingZone.findUnique({ where: { id: zone.id } });
  check("Switch the zone off", zone.active === false, `${r.status}`);
  const worldOn = await p.shippingZone.findFirst({ where: { active: true, countries: { contains: '"*"' } } });
  if (!worldOn) {
    check("A country whose zone is off disappears from checkout", !(await get("/checkout", ab)).html.includes('value="JP"'));
  } else check("No orders to a country whose zone is off (skipped: 'Rest of the world' is on)", true);
  r = await submit("/admin/shipping", sa, { formHtml: await actionForm("deleteZone", { id: zone.id }), has: "deleteZone" });
  check("Delete zone", !(await p.shippingZone.findUnique({ where: { id: zone.id } })), r.error.join(" ") || r.ok.join(" "));
  const cBefore = await p.order.count({ where: { userId: C.id } });
  r = await submit("/checkout", cu, { has: 'name="items"', set: { items: JSON.stringify([{ productId: prod.id, quantity: 1 }]), name: "QA Customer", phone: "9876543210", email: C.email, address: "12 Test Street, Pol area", city: "Patan", state: "Gujarat", pincode: "38426", paymentMethod: "UPI", country: "IN" } });
  check("India still needs a 6-digit PIN code", (await p.order.count({ where: { userId: C.id } })) === cBefore && r.error.some((e) => e.includes("PIN")), r.error.join(" "));

  /* 6c. Bundles, grouped products and automatic offers */
  console.log("\n── Bundles, groups and offers");
  const mkProduct = async (n, price, extra = {}) => {
    const sk = `QA-${n.replace(/\s+/g, "")}-${stamp}`.toUpperCase();
    const res = await submit("/admin/products/new", sa, {
      has: 'name="sku"',
      set: { name: `QA ${n} ${stamp}`, sku: sk, price: String(price), compareAtPrice: "", stock: "5", categoryId: cat.id, weave: "", fabric: "", color: "", description: "A test product used by the automated store test. It will be deleted.", active: "on", ...extra },
    });
    const row = await p.product.findFirst({ where: { sku: sk } });
    if (row) made.products.push(row.id);
    return [row, res];
  };
  const [p1] = await mkProduct("Saree", 10000);
  const [p2] = await mkProduct("Dupatta", 4000);
  let [bundle, br] = await mkProduct("Wedding Set", 15000, { type: "BUNDLE", compareAtPrice: "18000", components: JSON.stringify([{ productId: p1.id, quantity: 1 }, { productId: p2.id, quantity: 2 }]) });
  check("Create bundle (1 saree + 2 dupattas)", bundle?.type === "BUNDLE" && (await p.productLink.count({ where: { parentId: bundle.id } })) === 2, br.error.join(" ") || br.status);
  check("Bundle stock comes from its parts (min of 5/1 and 5/2 = 2)", bundle?.stock === 2, `stock ${bundle?.stock}`);
  let [group, gr] = await mkProduct("Collection", 1, { type: "GROUPED", components: JSON.stringify([{ productId: p1.id, quantity: 1 }, { productId: p2.id, quantity: 1 }]) });
  check("Create grouped product", group?.type === "GROUPED" && group.price === 4000 && group.stock === 10, gr.error.join(" ") || `${group?.price} ${group?.stock}`);
  const [, bad] = await mkProduct("Lonely", 5000, { type: "BUNDLE", components: JSON.stringify([{ productId: p1.id, quantity: 1 }]) });
  check("A bundle needs at least 2 pieces", bad.error.some((e) => e.includes("at least 2")), bad.error.join(" "));
  const bundlePage = (await get(`/product/${bundle.slug}`)).html;
  check("Bundle page lists what's in the set", bundlePage.includes(p1.name) && bundlePage.includes(p2.name) && bundlePage.includes("in the set"));
  const groupPage = (await get(`/product/${group.slug}`)).html;
  check("Grouped page lists its products to buy separately", groupPage.includes(p1.name) && groupPage.includes(p2.name) && groupPage.includes("Choose the pieces"));
  check("Shop card shows 'From' for the group", (await get(`/shop?category=${cat.slug}`)).html.includes("From"));

  r = await submit("/admin/offers/new", sa, { has: 'name="buyQty"', set: { name: `QA BOGO ${stamp}`, type: "BOGO", buyQty: "1", getQty: "1", percent: "100", scope: "product", productId: p2.id, active: "on", showOnProduct: "on", startsAt: "", endsAt: "" } });
  let offer = await p.offer.findFirst({ where: { name: `QA BOGO ${stamp}` } });
  if (offer) made.offers.push(offer.id);
  check("Create BOGO offer (buy 1 dupatta, get 1 free)", offer?.type === "BOGO" && offer.productId === p2.id, r.error.join(" ") || `${r.status} ${r.location}`);
  r = await submit("/admin/offers/new", sa, { has: 'name="buyQty"', set: { name: `QA Bad ${stamp}`, type: "BULK", buyQty: "1", percent: "10", scope: "all", active: "on" } });
  check("Quantity offer needs at least 2 pieces", !(await p.offer.findFirst({ where: { name: `QA Bad ${stamp}` } })) && r.error.length > 0, r.error.join(" "));
  check("Product page advertises the offer", (await get(`/product/${p2.slug}`)).html.includes("Buy 1, get 1 free"));
  check("Offers page lists it", (await get("/admin/offers", sa)).html.includes(`QA BOGO ${stamp}`));

  const B = await mkUser("buyer");
  made.users.push(B.id);
  const bu = await session(B.id);
  const buyerOrders = () => p.order.count({ where: { userId: B.id } });
  const india = { name: "QA Buyer", phone: "9876543210", email: B.email, address: "12 Test Street, Pol area", city: "Patan", state: "Gujarat", pincode: "384265", paymentMethod: "UPI", country: "IN", shipQuote: "0" };
  r = await submit("/checkout", bu, { has: 'name="items"', set: { ...india, items: JSON.stringify([{ productId: group.id, quantity: 1 }]) } });
  check("A grouped product itself can't be bought", (await buyerOrders()) === 0, r.error.join(" "));
  r = await submit("/checkout", bu, { has: 'name="items"', set: { ...india, items: JSON.stringify([{ productId: p1.id, quantity: 1 }]), offerQuote: "999" } });
  check("Out-of-date offer total refused", (await buyerOrders()) === 0 && r.error.some((e) => e.includes("offer")), r.error.join(" "));
  r = await submit("/checkout", bu, { has: 'name="items"', set: { ...india, items: JSON.stringify([{ productId: bundle.id, quantity: 1 }, { productId: p2.id, quantity: 2 }]), offerQuote: "4000" } });
  let bo = await p.order.findFirst({ where: { userId: B.id } });
  if (bo) made.orders.push(bo.id);
  check("Order: bundle + 2 dupattas with BOGO", !!bo && bo.subtotal === 23000 && bo.offerDiscount === 4000 && bo.total === 19000 && bo.offerName === "Buy 1, get 1 free", bo ? `${bo.subtotal} − ${bo.offerDiscount} = ${bo.total} (${bo.offerName})` : r.error.join(" "));
  const stockOf = async (x) => (await p.product.findUnique({ where: { id: x.id } })).stock;
  check("Bundle took its parts from stock (saree 4, dupatta 1)", (await stockOf(p1)) === 4 && (await stockOf(p2)) === 1, `${await stockOf(p1)} / ${await stockOf(p2)}`);
  check("Bundle now sold out; group stock updated", (await stockOf(bundle)) === 0 && (await stockOf(group)) === 5, `${await stockOf(bundle)} / ${await stockOf(group)}`);
  check("Admin order shows the offer", (await get(`/admin/orders/${bo.id}`, sa)).html.includes("Buy 1, get 1 free"));
  check("Offer usage counted on the Offers page", (await get("/admin/offers", sa)).html.includes("₹4,000"));
  r = await submit(`/admin/orders/${bo.id}`, sa, { has: 'name="paymentStatus"', set: { status: "CANCELLED", paymentStatus: "UNPAID" } });
  check("Cancelling puts the bundle's parts back", (await stockOf(p1)) === 5 && (await stockOf(p2)) === 5 && (await stockOf(bundle)) === 2, `${await stockOf(p1)} / ${await stockOf(p2)} / ${await stockOf(bundle)} ${r.error.join(" ")}`);

  r = await submit("/admin/offers", sa, { has: (f) => f.html.includes(offer.id) && f.html.includes("Pause"), button: "Pause" });
  check("Pause the offer", (await p.offer.findUnique({ where: { id: offer.id } })).active === false, `${r.status}`);
  check("Paused offer no longer advertised", !(await get(`/product/${p2.slug}`)).html.includes("Buy 1, get 1 free"));
  r = await submit("/admin/offers", sa, { formHtml: await actionForm("saveOffer", { id: offer.id, name: `QA BOGO ${stamp}`, type: "BULK", buyQty: "2", percent: "10", scope: "all", active: "on", showOnProduct: "on" }), has: "saveOffer" });
  offer = await p.offer.findUnique({ where: { id: offer.id } });
  check("Edit offer: 10% off 2 or more, everything", offer.type === "BULK" && offer.buyQty === 2 && offer.percent === 10 && offer.productId === null && offer.active, r.error.join(" ") || JSON.stringify(offer));
  r = await submit(`/admin/products/${p1.id}`, sa, { has: 'name="sku"', set: { type: "BUNDLE", components: JSON.stringify([{ productId: p2.id, quantity: 2 }]) } });
  check("A product inside a bundle can't become a bundle", (await p.product.findUnique({ where: { id: p1.id } })).type === "SIMPLE", r.error.join(" "));
  r = await submit("/admin/offers", sa, { has: (f) => f.html.includes(offer.id) && f.html.includes('title="Delete"'), button: "Delete" });
  check("Delete offer (order keeps its record)", !(await p.offer.findUnique({ where: { id: offer.id } })) && (await p.order.findUnique({ where: { id: bo.id } })).offerName === "Buy 1, get 1 free", `${r.status}`);

  /* 8. Roles */
  console.log("\n── Roles and staff (Super Admin)");
  r = await submit("/admin/roles", sa, { has: 'placeholder="e.g. Product Keeper"', set: { name: `QA Role ${stamp}`, description: "Test role", perm: ["products", "coupons"] } });
  let qaRole = await p.adminRole.findUnique({ where: { name: `QA Role ${stamp}` } });
  if (qaRole) made.roles.push(qaRole.id);
  check("Create a custom role", !!qaRole && JSON.parse(qaRole.permissions).join() === "products,coupons", r.error.join(" "));
  r = await submit("/admin/roles", sa, { has: 'placeholder="e.g. Product Keeper"', set: { name: `QA Empty ${stamp}`, perm: null } });
  check("A role needs at least one section", !(await p.adminRole.findUnique({ where: { name: `QA Empty ${stamp}` } })), r.error.join(" "));
  r = await submit("/admin/roles", sa, { has: 'placeholder="e.g. Product Keeper"', set: { name: "Sneaky", perm: ["*", "products"] } });
  const sneaky = await p.adminRole.findUnique({ where: { name: "Sneaky" } });
  if (sneaky) made.roles.push(sneaky.id);
  check("Form can't grant Super Admin ('*')", !!sneaky && !JSON.parse(sneaky.permissions).includes("*"), sneaky?.permissions);

  const keeperRole = await p.adminRole.findUnique({ where: { name: "Product Keeper" } });
  const editorRole = await p.adminRole.findUnique({ where: { name: "Blog Editor" } });
  r = await submit("/admin/staff", sa, { has: 'id="staff-email"', set: { email: K.email, roleId: keeperRole.id } });
  check("Add staff: Product Keeper", (await p.user.findUnique({ where: { id: K.id } })).adminRoleId === keeperRole.id, r.error.join(" ") || r.ok.join(" "));
  r = await submit("/admin/staff", sa, { has: 'id="staff-email"', set: { email: E.email, roleId: editorRole.id } });
  check("Add staff: Blog Editor", (await p.user.findUnique({ where: { id: E.id } })).adminRoleId === editorRole.id, r.error.join(" "));
  r = await submit("/admin/staff", sa, { has: 'id="staff-email"', set: { email: `nobody-${stamp}@example.test`, roleId: keeperRole.id } });
  check("Add staff: unknown email refused", r.error.some((e) => e.includes("No account")), r.error.join(" "));

  let ke = await session(K.id);
  let r2 = await get("/admin", ke);
  check("New staff must set up 2FA before the admin opens", r2.status === 307 && r2.location?.includes("/account/security"), r2.location ?? "");
  await p.user.updateMany({ where: { id: { in: [K.id, E.id] } }, data: { totpEnabled: true } });
  ke = await session(K.id);
  const ed = await session(E.id);

  console.log("\n── Product Keeper can only do products");
  r2 = await get("/admin", ke);
  check("Lands on Products (no dashboard)", r2.status === 307 && r2.location === "/admin/products", r2.location ?? "");
  const kp = await get("/admin/products", ke);
  check("Products page opens", kp.status === 200);
  check("Menu shows Products, not Orders or Staff", kp.html.includes('href="/admin/categories"') && !kp.html.includes('href="/admin/orders"') && !kp.html.includes('href="/admin/staff"'));
  for (const path of ["/admin/orders", `/admin/orders/${order.id}`, "/admin/customers", "/admin/chat", "/admin/staff", "/admin/roles", "/admin/blog"]) {
    const x = await get(path, ke);
    check(`Blocked: ${path}`, x.status === 307 && x.location === "/admin/products", `${x.status} → ${x.location}`);
  }
  // Replay the Super Admin's order form with the keeper's session: the server must refuse.
  const saOrderPage = (await get(`/admin/orders/${order.id}`, sa)).html;
  r = await submit(`/admin/orders/${order.id}`, ke, { formHtml: saOrderPage, has: 'name="paymentStatus"', set: { status: "CANCELLED" } });
  check("Order change from a Product Keeper is refused", (await p.order.findUnique({ where: { id: order.id } })).status === "DELIVERED", `${r.status} → ${r.location}`);
  r = await submit(`/admin/products/${prod.id}`, ke, { has: 'name="sku"', set: { stock: "7" } });
  check("Product Keeper can edit stock", (await p.product.findUnique({ where: { id: prod.id } })).stock === 7, r.error.join(" "));
  const notif = await fetch(BASE + "/api/admin/notifications", { headers: { Cookie: ke } }).then((x) => x.json());
  check("Bell shows no order/chat alerts to a Product Keeper", notif.counts.orders === 0 && notif.counts.chats === 0 && notif.items.every((n) => n.type.startsWith("STOCK_")), JSON.stringify(notif.counts));
  check("Chat API refused", (await fetch(BASE + "/api/admin/chat", { headers: { Cookie: ke } })).status === 403);
  check("Chat socket ticket refused", (await fetch(BASE + "/api/admin/chat/ticket", { headers: { Cookie: ke } })).status === 403);

  console.log("\n── Blog Editor");
  r2 = await get("/admin", ed);
  check("Lands on Blog", r2.status === 307 && r2.location === "/admin/blog", r2.location ?? "");
  const nasty = `Opening paragraph about **double ikat** weaving in Patan.\n\n## How it's dyed\n\n- Warp threads\n- Weft threads\n\n<script>alert('x')</script>\n\n[click me](javascript:alert(1)) and [our shop](/shop)\n\n> Each knot is tied by hand.`;
  r = await submit("/admin/blog/new", ed, { has: 'name="body"', button: "draft", set: { title: `QA Post ${stamp}`, slug: "", excerpt: "A test post.", body: nasty, tags: "craft, qa", coverImage: "" } });
  let post = await p.blogPost.findFirst({ where: { title: `QA Post ${stamp}` } });
  if (post) made.posts.push(post.id);
  check("Editor saves a draft", post?.status === "DRAFT" && post.authorId === E.id, r.error.join(" ") || `${r.status} ${r.location}`);
  check("Draft is not public", (await get(`/blog/${post.slug}`)).status === 404);
  r = await submit(`/admin/blog/${post.id}`, ed, { has: 'name="body"', button: "publish" });
  post = await p.blogPost.findUnique({ where: { id: post.id } });
  check("Editor publishes", post.status === "PUBLISHED" && !!post.publishedAt, r.error.join(" ") || r.ok.join(" "));
  const pub = await get(`/blog/${post.slug}`);
  check("Post is live", pub.status === 200 && pub.html.includes(`QA Post ${stamp}`));
  check("Formatting renders (heading, list, quote, bold)", /<h2[^>]*>How it(&#x27;|')s dyed<\/h2>/.test(pub.html) && pub.html.includes("<li>Warp threads</li>") && pub.html.includes("<blockquote") && pub.html.includes("<strong>double ikat</strong>"));
  check("Script in the post is shown as text, not run", !pub.html.includes("<script>alert(") && pub.html.includes("&lt;script&gt;"));
  check("javascript: link removed, safe link kept", !pub.html.includes('href="javascript:') && pub.html.includes('href="/shop"'));
  check("Blog list shows the post", (await get("/blog")).html.includes(`QA Post ${stamp}`));
  for (const path of ["/admin/products", "/admin/orders", "/admin/staff"]) {
    const x = await get(path, ed);
    check(`Blocked for editor: ${path}`, x.status === 307 && x.location === "/admin/blog", `${x.status} → ${x.location}`);
  }
  const saStaffPage = (await get("/admin/staff", sa)).html;
  await submit("/admin/staff", ed, { formHtml: saStaffPage, has: 'id="staff-email"', set: { email: C.email, roleId: superRole.id } });
  check("Editor can't make anyone staff (replayed Super Admin form)", (await p.user.findUnique({ where: { id: C.id } })).role === "CUSTOMER");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  const up = new FormData(); up.set("file", new Blob([png], { type: "image/png" }), "c.png");
  const upRes = await fetch(BASE + "/api/admin/upload", { method: "POST", body: up, headers: { Cookie: ed, Origin: BASE } });
  const upJson = await upRes.json();
  check("Editor can upload a cover image", upRes.status === 200 && /^\/uploads\//.test(upJson.url ?? ""), upRes.status);
  made.upload = upJson.url;
  r = await submit(`/admin/blog/${post.id}`, ed, { has: 'name="body"', button: "unpublish" });
  check("Unpublish hides the post", (await get(`/blog/${post.slug}`)).status === 404);

  console.log("\n── Super Admin safeguards");
  const staffHtml = (await get("/admin/staff", sa)).html;
  r = await submit("/admin/staff", sa, { formHtml: staffHtml, has: `value="${K.id}"`, set: { userId: SA.id, roleId: editorRole.id } });
  check("Can't change your own role", (await p.user.findUnique({ where: { id: SA.id } })).adminRoleId === superRole.id, r.error.join(" "));
  r = await submit("/admin/roles", sa, { formHtml: await actionForm("deleteRole", { id: keeperRole.id }), has: "deleteRole" });
  check("Can't delete a role that staff still have", !!(await p.adminRole.findUnique({ where: { id: keeperRole.id } })), r.error.join(" ") || "button disabled");
  r = await submit("/admin/roles", sa, { formHtml: await actionForm("deleteRole", { id: qaRole.id }), has: "deleteRole" });
  check("Delete an unused role", !(await p.adminRole.findUnique({ where: { id: qaRole.id } })), r.error.join(" ") || r.ok.join(" "));
  r = await submit("/admin/staff", sa, { has: `value="${K.id}"`, set: { roleId: editorRole.id } });
  check("Change staff role", (await p.user.findUnique({ where: { id: K.id } })).adminRoleId === editorRole.id, r.error.join(" ") || r.ok.join(" "));
  r = await submit("/admin/staff", sa, { formHtml: await actionForm("removeStaff", { userId: K.id }), has: "removeStaff" });
  const kNow = await p.user.findUnique({ where: { id: K.id } });
  check("Remove staff access (back to customer)", kNow.role === "CUSTOMER" && kNow.adminRoleId === null, r.error.join(" ") || `${kNow.role}`);
  const old = await get("/admin/products", ke);
  check("Removed staff's open session stops working", old.status === 307 && old.location?.includes("/account/login"), old.location ?? "");
  const saPage = await get("/admin", sa);
  check("Super Admin sees Staff and Roles", saPage.html.includes('href="/admin/staff"') && saPage.html.includes('href="/admin/roles"'));

  console.log("\n── Clean-up actions through the admin");
  const cp = (await get("/admin/coupons", sa)).html;
  check("A used coupon can't be deleted (keeps order history)", !parseForms(cp).some((f) => f.html.includes(coupon.id) && f.html.includes('title="Delete"')));
  r = await submit(`/admin/coupons`, sa, { has: (f) => f.html.includes(coupon.id) && f.html.includes("Pause"), button: "Pause" });
  check("Pause a coupon", (await p.coupon.findUnique({ where: { id: coupon.id } })).active === false, r.error.join(" ") || `${r.status}`);
} catch (e) {
  check("Test script error", false, e.stack);
} finally {
  /* Remove everything this test made */
  const orderIds = (await p.order.findMany({ where: { OR: [{ id: { in: made.orders } }, { userId: { in: made.users } }] }, select: { id: true } })).map((o) => o.id);
  await p.notification.deleteMany({ where: { refId: { in: [...orderIds, ...made.products] } } });
  await p.messageLog.deleteMany({ where: { orderId: { in: orderIds } } });
  await p.order.deleteMany({ where: { id: { in: orderIds } } });
  await p.shippingZone.deleteMany({ where: { OR: [{ id: { in: made.zones } }, { name: { startsWith: "QA " } }] } });
  await p.blogPost.deleteMany({ where: { OR: [{ id: { in: made.posts } }, { authorId: { in: made.users } }] } });
  await p.coupon.deleteMany({ where: { OR: [{ id: { in: made.coupons } }, { code: { startsWith: "QA" } , description: "QA test" }] } });
  await p.offer.deleteMany({ where: { OR: [{ id: { in: made.offers } }, { name: { startsWith: "QA " } }] } });
  await p.productLink.deleteMany({ where: { OR: [{ parentId: { in: made.products } }, { childId: { in: made.products } }] } });
  await p.product.deleteMany({ where: { id: { in: made.products } } });
  await p.category.deleteMany({ where: { id: { in: made.categories } } });
  await p.user.deleteMany({ where: { id: { in: made.users } } });
  await p.adminRole.deleteMany({ where: { OR: [{ id: { in: made.roles } }, { name: { startsWith: "QA " } }, { name: "Sneaky" }] } });
  if (made.upload) await import("node:fs").then((fs) => fs.rmSync("." + made.upload, { force: true }));
  const passed = results.filter(Boolean).length;
  console.log(`\n${passed}/${results.length} passed · test data removed (${orderIds.length} order(s), ${made.users.length} users)`);
  await p.$disconnect();
}
