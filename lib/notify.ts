import "server-only";
import { prisma } from "./db";
import { formatINR, RETURN_WINDOW_DAYS } from "./format";
import { makeT, type T } from "./i18n";
import { getAllLanguages, getDict } from "./i18n/server";
import { e164, sendEmail, sendSms, siteUrl, storeName } from "./messaging";
import { countryName } from "./shipping-rates";
import { payKey } from "./payments";

/** Customer texts go by Indian SMS; customers abroad get email only. */
const smsAllowed = (o: { country: string }) => o.country === "IN";

/*
  Who hears about what.

  Customer (email always, SMS for the big moments), in the language they ordered in:
    placed · confirmed · shipped · out for delivery · delivered · cancelled
    return requested · approved · received · rejected · refunded
  Admin:
    the bell in the admin panel (Notification rows) for new orders, cancellations, returns,
    chats and low stock; plus email (ADMIN_NOTIFY_EMAIL) and SMS (ADMIN_NOTIFY_PHONE) for new orders
    and for chats where the customer asks for a person.

  Every function here swallows its own errors: a notification must never break the action that caused it.
*/

export type OrderEvent = "placed" | "confirmed" | "shipped" | "out" | "delivered" | "cancelled";
export type ReturnEvent = "ret_requested" | "ret_approved" | "ret_received" | "ret_rejected" | "ret_refunded";
const SMS_EVENTS = new Set<string>(["placed", "shipped", "out", "delivered", "cancelled", "ret_refunded"]);
const LOW_STOCK = 3;

// Where your alerts go: ADMIN_NOTIFY_EMAIL, else the admin login email or the Gmail you send from,
// skipping addresses that can't receive mail (like admin@gujpatolas.local).
const deliverable = (e?: string) => !!e && /@[^@\s]+\.[a-z]{2,}$/i.test(e) && !/\.(local|test|example|invalid|localhost)$/i.test(e);
const adminEmail = () =>
  [process.env.ADMIN_NOTIFY_EMAIL, process.env.ADMIN_EMAIL, process.env.SMTP_USER].map((e) => e?.trim()).find(deliverable) || "";
const adminPhone = () => process.env.ADMIN_NOTIFY_PHONE || "";

async function tFor(lang: string): Promise<{ t: T; dir: "ltr" | "rtl" }> {
  const langs = await getAllLanguages();
  const info = langs.find((l) => l.code === lang);
  return { t: makeT(await getDict(info ? lang : "en")), dir: info?.dir === "rtl" ? "rtl" : "ltr" };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/* ── Admin bell ── */

export async function adminAlert(type: string, title: string, body: string, href: string, refId?: string) {
  try {
    await prisma.notification.create({ data: { type, title: title.slice(0, 160), body: body.slice(0, 400), href, refId: refId ?? null } });
  } catch (e) {
    console.error("adminAlert failed", e);
  }
}

/* ── Email layout: one branded, table-based template that renders in Gmail, Outlook and phone mail apps ── */

type OrderForEmail = {
  orderNumber: string; name: string; address: string; city: string; state: string; pincode: string; country: string;
  subtotal: number; discount: number; shipping: number; total: number; paymentMethod: string; couponCode: string | null;
  offerDiscount: number; offerName: string | null;
  courier: string | null; trackingNumber: string | null;
  items: { name: string; quantity: number; price: number }[];
};

function renderEmail(o: {
  t: T; dir: "ltr" | "rtl"; heading: string; greeting?: string; paragraphs: string[]; order?: OrderForEmail; showItems?: boolean;
  cta?: { label: string; href: string };
}) {
  const { t } = o;
  const store = storeName();
  const P = (s: string) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#17120f">${esc(s)}</p>`;
  const row = (k: string, v: string, strong = false) =>
    `<tr><td style="padding:6px 0;font-size:14px;color:#6e645a">${esc(k)}</td><td style="padding:6px 0;font-size:14px;text-align:${o.dir === "rtl" ? "left" : "right"};color:#17120f;${strong ? "font-weight:700;font-size:16px" : ""}">${esc(v)}</td></tr>`;

  let orderHtml = "";
  let orderText = "";
  if (o.order) {
    const ord = o.order;
    const items = o.showItems
      ? ord.items.map((i) => row(`${i.name} · ${t("msg.qty", { n: i.quantity })}`, formatINR(i.price * i.quantity))).join("")
      : "";
    orderHtml = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;border-top:1px solid #e8dcc8;border-bottom:1px solid #e8dcc8">
        ${row(t("msg.orderNo"), ord.orderNumber)}
        ${items}
        ${o.showItems ? row(t("msg.subtotal"), formatINR(ord.subtotal)) : ""}
        ${o.showItems && ord.offerDiscount > 0 ? row(`${t("msg.offer")}${ord.offerName ? ` (${ord.offerName})` : ""}`, `−${formatINR(ord.offerDiscount)}`) : ""}
        ${o.showItems && ord.discount > 0 ? row(`${t("msg.discount")}${ord.couponCode ? ` (${ord.couponCode})` : ""}`, `−${formatINR(ord.discount)}`) : ""}
        ${o.showItems ? row(t("msg.shipping"), ord.shipping ? formatINR(ord.shipping) : t("msg.free")) : ""}
        ${row(t("msg.total"), formatINR(ord.total), true)}
        ${row(t("msg.payment"), t(`msg.${payKey(ord.paymentMethod)}`))}
        ${ord.courier ? row(t("msg.courier"), ord.courier) : ""}
        ${ord.trackingNumber ? row(t("msg.tracking"), ord.trackingNumber) : ""}
      </table>
      ${o.showItems ? `<p style="margin:0 0 6px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#6e645a">${esc(t("msg.shipTo"))}</p>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#17120f">${esc(ord.name)}<br>${esc(ord.address)}<br>${esc(`${ord.city}${ord.state ? `, ${ord.state}` : ""} ${ord.pincode}`)}${ord.country !== "IN" ? `<br>${esc(countryName(ord.country))}` : ""}</p>` : ""}`;
    orderText = [
      `${t("msg.orderNo")}: ${ord.orderNumber}`,
      ...(o.showItems ? ord.items.map((i) => `- ${i.name} × ${i.quantity}: ${formatINR(i.price * i.quantity)}`) : []),
      `${t("msg.total")}: ${formatINR(ord.total)} (${t(`msg.${payKey(ord.paymentMethod)}`)})`,
      ...(ord.trackingNumber ? [`${t("msg.courier")}: ${ord.courier ?? ""} · ${t("msg.tracking")}: ${ord.trackingNumber}`] : []),
    ].join("\n");
  }

  const cta = o.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 24px"><tr><td style="background:#7a1a22;border-radius:8px">
        <a href="${esc(o.cta.href)}" style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:600;letter-spacing:.04em;color:#fbf7ee;text-decoration:none">${esc(o.cta.label)}</a>
      </td></tr></table>`
    : "";
  const signoff = t("msg.signoff", { store }).split("\n").map(esc).join("<br>");

  const html = `<!DOCTYPE html><html dir="${o.dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(o.heading)}</title></head>
<body style="margin:0;padding:0;background:#f5efe4;font-family:-apple-system,'Segoe UI',Roboto,'Noto Sans','Noto Sans Devanagari','Noto Sans Gujarati',Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5efe4;padding:28px 12px"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fffdf8;border-radius:16px;overflow:hidden;border:1px solid #e8dcc8">
      <tr><td style="background:#4c0d13;padding:22px 28px">
        <span style="font-family:Georgia,'Times New Roman',serif;font-size:24px;color:#fbf7ee">◆ GUJ <i style="color:#d99a2b">Patolas</i></span>
      </td></tr>
      <tr><td style="height:6px;background:repeating-linear-gradient(45deg,#7a1a22 0 6px,#d99a2b 6px 12px)"></td></tr>
      <tr><td style="padding:30px 28px 8px">
        <h1 style="margin:0 0 18px;font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:28px;line-height:1.2;color:#7a1a22">${esc(o.heading)}</h1>
        ${o.greeting ? P(o.greeting) : ""}
        ${o.paragraphs.map(P).join("")}
        ${orderHtml}
        ${cta}
        <p style="margin:0 0 26px;font-size:15px;line-height:1.6;color:#17120f">${signoff}</p>
      </td></tr>
      <tr><td style="padding:18px 28px;background:#f5efe4;font-size:12px;line-height:1.5;color:#6e645a">${esc(t("msg.footer", { store }))}</td></tr>
    </table>
  </td></tr></table>
</body></html>`;

  const text = [o.heading, "", o.greeting ?? "", ...o.paragraphs, "", orderText, "", o.cta ? `${o.cta.label}: ${o.cta.href}` : "", "", t("msg.signoff", { store })]
    .filter((l, i, a) => !(l === "" && a[i - 1] === ""))
    .join("\n")
    .trim();
  return { html, text };
}

/* ── Order events ── */

export async function notifyOrder(orderId: string, event: OrderEvent, opts: { byCustomer?: boolean } = {}) {
  try {
    const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order) return;
    const { t, dir } = await tFor(order.lang);
    const store = storeName();
    const url = `${siteUrl()}/account/orders/${order.id}`;
    const v = { store, number: order.orderNumber, total: formatINR(order.total), amount: formatINR(order.total), days: RETURN_WINDOW_DAYS };

    const paragraphs = [t(`msg.${event}.intro`, v)];
    if (event === "cancelled" && order.paymentStatus === "PAID") paragraphs.push(t("msg.cancelled.refund", v));
    if (event === "out" && order.paymentMethod === "COD" && order.paymentStatus !== "PAID") paragraphs.push(t("msg.out.codNote", v));
    if (event === "placed" && order.paymentMethod === "LINK") paragraphs.push(t("msg.placed.linkNote", v));

    const tracking = (event === "shipped" || event === "out") && order.trackingUrl ? order.trackingUrl : null;
    const { html, text } = renderEmail({
      t, dir,
      heading: t(`msg.${event}.head`, v),
      greeting: t("msg.hello", { name: order.name.split(" ")[0] }),
      paragraphs,
      order,
      showItems: event === "placed",
      cta: { label: t(tracking ? "msg.trackBtn" : "msg.view"), href: tracking ?? url },
    });
    const jobs: Promise<unknown>[] = [
      sendEmail({ to: order.email, subject: t(`msg.${event}.subject`, v), html, text, template: `order.${event}`, orderId: order.id }),
    ];

    if (SMS_EVENTS.has(event) && smsAllowed(order)) {
      const sms =
        event === "shipped"
          ? t("msg.shipped.sms", { ...v, url: tracking ?? url, via: order.trackingNumber ? t("msg.shipped.via", { courier: order.courier ?? "", tracking: order.trackingNumber }) : "" })
          : event === "out"
            ? t("msg.out.sms", { ...v, cod: order.paymentMethod === "COD" && order.paymentStatus !== "PAID" ? t("msg.out.smsCod", v) : "" })
            : t(`msg.${event}.sms`, { ...v, url });
      jobs.push(sendSms({ to: order.phone, body: sms, template: `order.${event}`, orderId: order.id }));
    }

    if (event === "placed") jobs.push(alertNewOrder(order));
    if (event === "cancelled" && opts.byCustomer) {
      jobs.push(adminAlert("ORDER_CANCELLED", `Order ${order.orderNumber} cancelled by the customer`, `${order.name} · ${formatINR(order.total)}`, `/admin/orders/${order.id}`, order.id));
    }
    await Promise.all(jobs);
  } catch (e) {
    console.error("notifyOrder failed", event, e);
  }
}

async function alertNewOrder(order: { id: string; orderNumber: string; name: string; city: string; country: string; total: number; paymentMethod: string; phone: string; email: string; items: { name: string; quantity: number; productId: string | null }[] }) {
  const pieces = order.items.reduce((n, i) => n + i.quantity, 0);
  const summary = `${order.name}, ${order.city}${order.country !== "IN" ? `, ${countryName(order.country)}` : ""} · ${formatINR(order.total)} · ${order.paymentMethod} · ${pieces} ${pieces === 1 ? "piece" : "pieces"}`;
  const href = `/admin/orders/${order.id}`;
  const jobs: Promise<unknown>[] = [adminAlert("ORDER_NEW", `New order ${order.orderNumber}`, summary, href, order.id)];

  const to = adminEmail();
  if (to) {
    const t = makeT(await getDict("en"));
    const { html, text } = renderEmail({
      t, dir: "ltr",
      heading: `New order ${order.orderNumber}`,
      paragraphs: [summary, `Customer: ${order.email} · ${order.phone}`, ...order.items.map((i) => `• ${i.name} × ${i.quantity}`)],
      cta: { label: "Open in admin", href: `${siteUrl()}${href}` },
    });
    jobs.push(sendEmail({ to, subject: `🛍 New order ${order.orderNumber} · ${formatINR(order.total)}`, html, text, template: "admin.order", orderId: order.id }));
  }
  if (adminPhone()) {
    jobs.push(sendSms({ to: adminPhone(), body: `${storeName()}: New order ${order.orderNumber} ${formatINR(order.total)} (${order.paymentMethod}) from ${order.name}, ${order.city}.`, template: "admin.order", orderId: order.id }));
  }

  // Low stock after this sale
  const ids = order.items.map((i) => i.productId).filter((x): x is string => !!x);
  if (ids.length) {
    const low = await prisma.product.findMany({ where: { id: { in: ids }, stock: { lte: LOW_STOCK } }, select: { id: true, name: true, stock: true } });
    for (const p of low) {
      jobs.push(adminAlert("STOCK_LOW", p.stock === 0 ? `Sold out: ${p.name}` : `Low stock: ${p.name}`, p.stock === 0 ? "No pieces left. Restock or hide it." : `${p.stock} left after order ${order.orderNumber}.`, `/admin/products/${p.id}`, p.id));
    }
  }
  await Promise.all(jobs);
}

/* ── Returns ── */

export async function notifyReturn(returnId: string, event: ReturnEvent) {
  try {
    const rr = await prisma.returnRequest.findUnique({ where: { id: returnId }, include: { order: { include: { items: true } } } });
    if (!rr) return;
    const order = rr.order;
    const { t, dir } = await tFor(order.lang);
    const amount = formatINR(rr.refundAmount ?? order.total);
    const v = { store: storeName(), number: order.orderNumber, amount, total: formatINR(order.total) };
    const paragraphs = [t(`msg.${event}.intro`, v)];
    if (event === "ret_refunded" && rr.refundRef) paragraphs.push(t("msg.ret_refunded.ref", { ref: rr.refundRef }));
    if (rr.adminNote && event !== "ret_requested") paragraphs.push(t("msg.note", { note: rr.adminNote }));
    const url = `${siteUrl()}/account/orders/${order.id}`;
    const { html, text } = renderEmail({
      t, dir,
      heading: t(`msg.${event}.head`, v),
      greeting: t("msg.hello", { name: order.name.split(" ")[0] }),
      paragraphs,
      order,
      cta: { label: t("msg.view"), href: url },
    });
    const jobs: Promise<unknown>[] = [sendEmail({ to: order.email, subject: t(`msg.${event}.subject`, v), html, text, template: `return.${event}`, orderId: order.id })];
    if (SMS_EVENTS.has(event) && smsAllowed(order)) jobs.push(sendSms({ to: order.phone, body: t(`msg.${event}.sms`, v), template: `return.${event}`, orderId: order.id }));
    if (event === "ret_requested") {
      jobs.push(adminAlert("RETURN_NEW", `Return requested for ${order.orderNumber}`, `${order.name} · ${rr.reason}`, "/admin/returns", rr.id));
    }
    await Promise.all(jobs);
  } catch (e) {
    console.error("notifyReturn failed", event, e);
  }
}

/* ── Live chat ── */

/**
 * new      a visitor started a conversation
 * handoff  the visitor asked for a person: also emails and texts the admin (at most once an hour per chat)
 * message  a new message in an ongoing chat: at most one bell entry per chat every 5 minutes
 */
export async function notifyChat(threadId: string, kind: "new" | "handoff" | "message", preview: string) {
  try {
    const href = `/admin/chat?thread=${threadId}`;
    const text = preview.length > 140 ? `${preview.slice(0, 137)}…` : preview;
    if (kind === "message") {
      const recent = await prisma.notification.findFirst({
        where: { refId: threadId, type: { startsWith: "CHAT_" }, createdAt: { gt: new Date(Date.now() - 5 * 60_000) } },
      });
      if (recent) return;
      return adminAlert("CHAT_MESSAGE", "New chat message", text, href, threadId);
    }
    if (kind === "new") return adminAlert("CHAT_NEW", "New chat started", text, href, threadId);

    const already = await prisma.notification.findFirst({ where: { refId: threadId, type: "CHAT_HANDOFF", createdAt: { gt: new Date(Date.now() - 60 * 60_000) } } });
    if (already) return;
    const jobs: Promise<unknown>[] = [adminAlert("CHAT_HANDOFF", "A customer wants to talk to a person", text, href, threadId)];
    const to = adminEmail();
    if (to) {
      const t = makeT(await getDict("en"));
      const { html, text: plain } = renderEmail({
        t, dir: "ltr",
        heading: "A customer is waiting in live chat",
        paragraphs: [`They asked to talk to a person. Their last message: “${text}”`],
        cta: { label: "Open live chat", href: `${siteUrl()}${href}` },
      });
      jobs.push(sendEmail({ to, subject: "💬 Customer waiting in live chat", html, text: plain, template: "admin.chat" }));
    }
    if (adminPhone()) jobs.push(sendSms({ to: adminPhone(), body: `${storeName()}: A customer is waiting in live chat. ${siteUrl()}${href}`, template: "admin.chat" }));
    await Promise.all(jobs);
  } catch (e) {
    console.error("notifyChat failed", kind, e);
  }
}

/* ── One-time code delivery ── */

export async function deliverOtp(o: { code: string; phone: string; email: string | null; lang: string }) {
  const { t, dir } = await tFor(o.lang);
  const store = storeName();
  const smsOk = await sendSms({ to: e164(o.phone), body: t("otp.sms", { code: o.code, store }), template: "otp.checkout" });
  // If SMS isn't set up (or failed), the code also goes to the account's email so checkout isn't blocked.
  if (!smsOk && o.email) {
    const { html, text } = renderEmail({
      t, dir,
      heading: t("otp.subject", { code: o.code, store }),
      paragraphs: [t("otp.emailIntro"), o.code, t("otp.emailWarn")],
    });
    await sendEmail({ to: o.email, subject: t("otp.subject", { code: o.code, store }), html, text, template: "otp.checkout" });
  }
  return true;
}

/** A test email and SMS to the admin, from /admin/messages. */
export async function sendTestMessages() {
  const t = makeT(await getDict("en"));
  const { html, text } = renderEmail({
    t, dir: "ltr",
    heading: "Test email from your store",
    paragraphs: ["If you can read this, order emails are working.", `Sent ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}.`],
    cta: { label: "Open admin", href: `${siteUrl()}/admin` },
  });
  const email = adminEmail() ? await sendEmail({ to: adminEmail(), subject: `Test email · ${storeName()}`, html, text, template: "admin.test" }) : false;
  const sms = adminPhone() ? await sendSms({ to: adminPhone(), body: `${storeName()}: test SMS. Order texts are working.`, template: "admin.test" }) : false;
  return { email, sms, emailTo: adminEmail(), smsTo: adminPhone() };
}
