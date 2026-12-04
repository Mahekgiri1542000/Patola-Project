import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { prisma } from "./db";

/*
  Email and SMS, behind one small interface. Providers are chosen in .env:

    EMAIL_PROVIDER = resend | brevo | smtp     (blank: nothing is sent, every message is logged)
    SMS_PROVIDER   = fast2sms | twilio         (blank: same)

  Every message, sent or not, is written to MessageLog and shown at /admin/messages,
  so the whole flow can be tested before any provider is signed up for.
  Sending never throws: a failed email must not break checkout.
*/

const TIMEOUT = 10_000;

export type Channel = "EMAIL" | "SMS";
type Base = { template: string; orderId?: string | null };
export type EmailMsg = Base & { to: string; subject: string; html: string; text: string };
export type SmsMsg = Base & { to: string; body: string };

// The settings each provider needs. A provider counts as switched on only when all of them are filled in;
// until then messages are logged, not attempted (so a half-finished .env never makes checkout fail).
const NEEDS: Record<string, string[]> = {
  resend: ["RESEND_API_KEY", "EMAIL_FROM"],
  brevo: ["BREVO_API_KEY", "EMAIL_FROM"],
  smtp: ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"], // sender defaults to SMTP_USER
  fast2sms: ["FAST2SMS_API_KEY"],
  twilio: ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM"],
};
const chosen = (key: string) => (process.env[key] || "").trim().toLowerCase() || null;
/** What's chosen in .env and which of its settings are still empty (for Admin → Email & SMS). */
export function providerSetup(kind: "email" | "sms") {
  const name = chosen(kind === "email" ? "EMAIL_PROVIDER" : "SMS_PROVIDER");
  const needs = name ? NEEDS[name] : undefined;
  const missing = needs ? needs.filter((k) => !(process.env[k] || "").trim()) : [];
  return { name, known: !!needs, missing, ready: !!needs && missing.length === 0 };
}
export const emailProvider = () => (providerSetup("email").ready ? chosen("EMAIL_PROVIDER") : null);
export const smsProvider = () => (providerSetup("sms").ready ? chosen("SMS_PROVIDER") : null);
export const storeName = () => process.env.STORE_NAME || "GUJ Patolas";
export const siteUrl = () => (process.env.SITE_URL || "http://localhost:3000").replace(/\/+$/, "");

/** "Name <a@b.c>" → { name, email } */
function parseFrom(v: string) {
  const m = v.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return m ? { name: m[1].replace(/^"|"$/g, "") || storeName(), email: m[2] } : { name: storeName(), email: v.trim() };
}
const fromAddress = () =>
  process.env.EMAIL_FROM?.trim() || `${storeName()} <${process.env.SMTP_USER?.trim() || "no-reply@example.com"}>`;

/** Indian 10-digit mobile → E.164. Other formats pass through. */
export const e164 = (phone: string) => {
  const d = phone.replace(/[^\d+]/g, "");
  if (/^[6-9]\d{9}$/.test(d)) return `+91${d}`;
  if (/^91[6-9]\d{9}$/.test(d)) return `+${d}`;
  return d;
};

async function log(channel: Channel, m: { to: string; subject?: string; body: string; template: string; orderId?: string | null }, status: string, provider: string | null, error?: string) {
  await prisma.messageLog
    .create({ data: { channel, to: m.to, subject: m.subject ?? null, body: m.body.slice(0, 4000), template: m.template, status, provider, error: error?.slice(0, 500) ?? null, orderId: m.orderId ?? null } })
    .catch((e) => console.error("messageLog write failed", e));
  if (status === "LOGGED" && process.env.NODE_ENV !== "production") {
    console.info(`[${channel} not sent: no provider] to ${m.to} · ${m.subject ?? ""}\n${m.body}`);
  }
}

async function check(res: Response) {
  if (res.ok) return;
  const text = await res.text().catch(() => "");
  throw new Error(`${res.status} ${text.slice(0, 300)}`);
}

let smtp: Transporter | null = null;
function smtpTransport() {
  if (!smtp) {
    const port = Number(process.env.SMTP_PORT || 587);
    smtp = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      connectionTimeout: TIMEOUT,
      socketTimeout: TIMEOUT,
    });
  }
  return smtp;
}

export async function sendEmail(m: EmailMsg): Promise<boolean> {
  const provider = emailProvider();
  const logged = { to: m.to, subject: m.subject, body: m.text, template: m.template, orderId: m.orderId };
  if (!provider) return log("EMAIL", logged, "LOGGED", null).then(() => false);
  try {
    const from = parseFrom(fromAddress());
    if (provider === "resend") {
      await check(
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({ from: `${from.name} <${from.email}>`, to: [m.to], subject: m.subject, html: m.html, text: m.text }),
          signal: AbortSignal.timeout(TIMEOUT),
        }),
      );
    } else if (provider === "brevo") {
      await check(
        await fetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: { "api-key": String(process.env.BREVO_API_KEY), "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ sender: from, to: [{ email: m.to }], subject: m.subject, htmlContent: m.html, textContent: m.text }),
          signal: AbortSignal.timeout(TIMEOUT),
        }),
      );
    } else if (provider === "smtp") {
      await smtpTransport().sendMail({ from: { name: from.name, address: from.email }, to: m.to, subject: m.subject, html: m.html, text: m.text });
    } else {
      throw new Error(`Unknown EMAIL_PROVIDER "${provider}"`);
    }
    await log("EMAIL", logged, "SENT", provider);
    return true;
  } catch (e) {
    console.error("email failed", m.template, e);
    await log("EMAIL", logged, "FAILED", provider, e instanceof Error ? e.message : String(e));
    return false;
  }
}

export async function sendSms(m: SmsMsg): Promise<boolean> {
  const provider = smsProvider();
  const logged = { to: m.to, body: m.body, template: m.template, orderId: m.orderId };
  if (!provider) return log("SMS", logged, "LOGGED", null).then(() => false);
  try {
    if (provider === "fast2sms") {
      // Quick route: free text, Indian numbers only. For the DLT route, register templates with your operator first.
      await check(
        await fetch("https://www.fast2sms.com/dev/bulkV2", {
          method: "POST",
          headers: { authorization: String(process.env.FAST2SMS_API_KEY), "Content-Type": "application/json" },
          body: JSON.stringify({ route: "q", message: m.body, numbers: e164(m.to).replace(/^\+91/, ""), flash: 0 }),
          signal: AbortSignal.timeout(TIMEOUT),
        }),
      );
    } else if (provider === "twilio") {
      const sid = String(process.env.TWILIO_ACCOUNT_SID);
      await check(
        await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
          method: "POST",
          headers: {
            Authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64")}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({ To: e164(m.to), From: String(process.env.TWILIO_FROM), Body: m.body }),
          signal: AbortSignal.timeout(TIMEOUT),
        }),
      );
    } else {
      throw new Error(`Unknown SMS_PROVIDER "${provider}"`);
    }
    await log("SMS", logged, "SENT", provider);
    return true;
  } catch (e) {
    console.error("sms failed", m.template, e);
    await log("SMS", logged, "FAILED", provider, e instanceof Error ? e.message : String(e));
    return false;
  }
}
