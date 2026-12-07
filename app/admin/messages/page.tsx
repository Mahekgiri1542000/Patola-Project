import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { emailProvider, providerSetup, smsProvider } from "@/lib/messaging";
import { otpMode } from "@/lib/otp";
import { TestButton } from "./TestButton";

export const metadata = { title: "Email & SMS" };

type SP = { channel?: string; status?: string };

const STATUS_STYLE: Record<string, string> = {
  SENT: "bg-[#e3f1e6] text-[#1f6b35]",
  FAILED: "bg-[#f8e6e4] text-[#8a1c1c]",
  LOGGED: "bg-ink/[0.06] text-ink/70",
};
const STATUS_LABEL: Record<string, string> = { SENT: "Sent", FAILED: "Failed", LOGGED: "Not sent (no provider)" };

/** Hide the middle of a phone number or email address so the log is safe to have on screen. */
const mask = (v: string) => (v.includes("@") ? v.replace(/^(.{2}).*(@.*)$/, "$1•••$2") : v.replace(/^(\+?\d{0,4})\d+(\d{3})$/, "$1•••••$2"));

function Setting({ label, value, ok, hint }: { label: string; value: string; ok: boolean; hint: string }) {
  return (
    <div className="card p-5">
      <p className="text-[13px] text-muted">{label}</p>
      <p className="mt-1.5 flex items-center gap-2 text-[17px] font-semibold">
        <span className={`h-2.5 w-2.5 rounded-full ${ok ? "bg-[#2f9a52]" : "bg-marigold"}`} aria-hidden />
        {value}
      </p>
      <p className="mt-1.5 text-[12.5px] text-muted">{hint}</p>
    </div>
  );
}

export default async function MessagesPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("messages");
  const sp = await searchParams;
  const where = {
    ...(sp.channel === "EMAIL" || sp.channel === "SMS" ? { channel: sp.channel } : {}),
    ...(sp.status && STATUS_LABEL[sp.status] ? { status: sp.status } : {}),
  };
  const [logs, failed24] = await Promise.all([
    prisma.messageLog.findMany({ where, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.messageLog.count({ where: { status: "FAILED", createdAt: { gt: new Date(Date.now() - 86_400_000) } } }),
  ]);
  const orderIds = [...new Set(logs.map((l) => l.orderId).filter((x): x is string => !!x))];
  const orders = new Map((await prisma.order.findMany({ where: { id: { in: orderIds } }, select: { id: true, orderNumber: true } })).map((o) => [o.id, o.orderNumber]));

  const email = emailProvider();
  const sms = smsProvider();
  // When a provider is chosen but not finished, say exactly which .env lines are still empty.
  const hintFor = (kind: "email" | "sms", fallback: string) => {
    const p = providerSetup(kind);
    if (p.name && !p.known) return `"${p.name}" isn't a supported provider. Check ${kind === "email" ? "EMAIL_PROVIDER" : "SMS_PROVIDER"} in .env.`;
    if (p.name && p.missing.length) return `${p.name} is chosen, but these are still empty in .env: ${p.missing.join(", ")}. Messages are only logged until then.`;
    return fallback;
  };
  const otp = otpMode();
  const qs = (patch: Partial<SP>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    return p.size ? `/admin/messages?${p}` : "/admin/messages";
  };
  const chip = (on: boolean) => `rounded-full px-3 py-1 text-[12.5px] ${on ? "bg-ink text-ivory" : "bg-ink/[0.05] text-ink/70 hover:bg-ink/10"}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl">Email <span className="italic text-maroon">&amp; SMS</span></h1>
        <p className="mt-2 max-w-3xl text-sm text-muted">
          Customers get an email at every step of their order (placed, confirmed, shipped, out for delivery, delivered, cancelled, returns and refunds)
          and an SMS for the big moments. You get the bell in this panel, plus an email and SMS for each new order and whenever a chat customer asks for a person.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Setting label="Email" value={email ? `On · ${email}` : "Not set up"} ok={!!email} hint={email ? "Order emails are being sent." : hintFor("email", "Messages are only logged below. Set EMAIL_PROVIDER in .env (Resend, Brevo or SMTP).")} />
        <Setting label="SMS" value={sms ? `On · ${sms}` : "Not set up"} ok={!!sms} hint={sms ? "Order texts are being sent." : hintFor("sms", "Texts are only logged below. Set SMS_PROVIDER in .env (Fast2SMS or Twilio). Until then, checkout codes go by email.")} />
        <Setting
          label="Mobile check at checkout"
          value={otp === "off" ? "Off" : otp === "all" ? "All orders" : "Cash on delivery only"}
          ok={otp !== "off"}
          hint="A 6-digit code confirms the customer's number. Change with CHECKOUT_OTP (cod, all or off)."
        />
      </div>

      <section className="card flex flex-wrap items-start justify-between gap-4 p-5">
        <div className="max-w-xl">
          <p className="font-semibold">Check it works</p>
          <p className="mt-1 text-sm text-muted">Sends a test email to ADMIN_NOTIFY_EMAIL (or ADMIN_EMAIL) and a test SMS to ADMIN_NOTIFY_PHONE.</p>
        </div>
        <TestButton />
      </section>

      {failed24 > 0 && (
        <p className="alert-error">
          {failed24} {failed24 === 1 ? "message" : "messages"} failed in the last 24 hours. Open one below to see the error the provider gave.
        </p>
      )}

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 p-5 pb-4">
          <p className="mr-auto font-semibold">Log <span className="font-normal text-muted">· latest 100</span></p>
          {[["", "All"], ["EMAIL", "Email"], ["SMS", "SMS"]].map(([v, l]) => (
            <Link key={l} href={qs({ channel: v || undefined })} className={chip((sp.channel ?? "") === v)}>{l}</Link>
          ))}
          <span className="mx-1 h-5 w-px bg-line" aria-hidden />
          {[["", "Any status"], ["SENT", "Sent"], ["FAILED", "Failed"], ["LOGGED", "Not sent"]].map(([v, l]) => (
            <Link key={l} href={qs({ status: v || undefined })} className={chip((sp.status ?? "") === v)}>{l}</Link>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="bg-ink/[0.03] text-left text-[11.5px] text-muted">
              <tr>
                <th className="px-5 py-2.5">When</th>
                <th className="px-5 py-2.5">Type</th>
                <th className="px-5 py-2.5">To</th>
                <th className="px-5 py-2.5">Message</th>
                <th className="px-5 py-2.5">Order</th>
                <th className="px-5 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {logs.map((l) => {
                // A one-time code that reached the customer is never shown here.
                const hideBody = l.template.startsWith("otp") && l.status === "SENT";
                return (
                  <tr key={l.id} className="align-top hover:bg-ink/[0.02]">
                    <td className="whitespace-nowrap px-5 py-3 text-muted">{formatDateTime(l.createdAt)}</td>
                    <td className="px-5 py-3">
                      <span className="rounded-md bg-ink/[0.05] px-1.5 py-0.5 font-mono text-[11px]">{l.channel}</span>
                      <span className="mt-1 block text-[11.5px] text-muted">{l.template}</span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 font-mono text-[12px]">{mask(l.to)}</td>
                    <td className="max-w-md px-5 py-3">
                      <details>
                        <summary className="cursor-pointer truncate">{l.subject ?? (l.template.startsWith("otp") ? "One-time code" : l.body.slice(0, 90))}</summary>
                        <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-ink/[0.03] p-3 font-sans text-[12.5px] text-ink/80">{hideBody ? "(code hidden)" : l.body}</pre>
                        {l.error && <p className="mt-2 text-[12px] text-[#8a1c1c]">{l.error}</p>}
                      </details>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      {l.orderId && orders.get(l.orderId) ? (
                        <Link href={`/admin/orders/${l.orderId}`} className="font-mono text-[12px] text-maroon hover:underline">{orders.get(l.orderId)}</Link>
                      ) : (
                        <span className="text-muted">-</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${STATUS_STYLE[l.status] ?? ""}`}>{STATUS_LABEL[l.status] ?? l.status}</span>
                    </td>
                  </tr>
                );
              })}
              {logs.length === 0 && (
                <tr><td colSpan={6} className="px-5 py-12 text-center text-muted">No messages yet. They appear here as orders come in.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
