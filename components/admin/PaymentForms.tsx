"use client";

import { useActionState, useState } from "react";
import type { AdminFormState } from "@/app/admin/actions";
import { savePaymentMethod, testRazorpayConnection } from "@/app/admin/payments/actions";
import { formatINR } from "@/lib/format";
import type { PayMethod } from "@/lib/payments";

const Msg = ({ s }: { s: AdminFormState }) =>
  s?.error ? <p className="alert-error mt-3">{s.error}</p> : s?.ok ? <p className="alert-ok mt-3">{s.ok}</p> : null;

export type MethodRow = {
  key: PayMethod;
  label: string;
  where: string;
  about: string;
  enabled: boolean;
  /** Can't be used right now even though it's on (e.g. no keys), and why. */
  problem: string | null;
  minOrder: number | null;
  maxOrder: number | null;
  abroad: boolean;
  upiId: string | null;
  payeeName: string | null;
  keyId: string | null;
  hasSecret: boolean;
  hasWebhook: boolean;
  mode: "test" | "live" | null;
  checkedAt: string | null;
  orders: number;
};

const limits = (m: Pick<MethodRow, "minOrder" | "maxOrder">) =>
  m.minOrder !== null && m.maxOrder !== null ? `Orders ${formatINR(m.minOrder)} to ${formatINR(m.maxOrder)}`
  : m.minOrder !== null ? `Orders from ${formatINR(m.minOrder)}`
  : m.maxOrder !== null ? `Orders up to ${formatINR(m.maxOrder)}`
  : "Any order amount";

function Badge({ tone, children }: { tone: "on" | "off" | "warn" | "info"; children: React.ReactNode }) {
  const cls = { on: "bg-teal-soft text-teal", off: "bg-sand text-muted", warn: "bg-marigold-soft text-[#7a5300]", info: "bg-[#e6ebf7] text-[#2c3e7a]" }[tone];
  return <span className={`rounded-full px-2.5 py-0.5 text-[11px] ${cls}`}>{children}</span>;
}

/** One payment method: summary, and an editor for its settings. */
export function PaymentMethodCard({ m, canEditKeys, webhookUrl, children }: { m: MethodRow; canEditKeys: boolean; webhookUrl: string; children?: React.ReactNode }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(savePaymentMethod, undefined);
  const [testState, testAction, testing] = useActionState<AdminFormState, FormData>(testRazorpayConnection, undefined);
  const [open, setOpen] = useState(false);
  const id = (f: string) => `${f}-${m.key}`;

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-display text-2xl">{m.label}</h2>
        <Badge tone={m.enabled && !m.problem ? "on" : m.enabled ? "warn" : "off"}>{m.enabled ? (m.problem ? "On, not working" : "On") : "Off"}</Badge>
        {m.mode && <Badge tone={m.mode === "live" ? "info" : "warn"}>{m.mode === "live" ? "Live keys" : "Test keys"}</Badge>}
        <span className="ml-auto text-xs text-muted">{m.orders} order{m.orders === 1 ? "" : "s"}</span>
      </div>
      <p className="mt-2 text-sm text-muted">{m.about}</p>
      <p className="mt-1 text-sm">{m.where} · {limits(m)}{m.key === "UPI" && m.upiId ? ` · UPI ID ${m.upiId}` : ""}</p>
      {m.problem && <p className="mt-2 rounded-lg bg-marigold-soft p-2 text-xs text-[#7a5300]">{m.problem}</p>}

      {!open && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpen(true)}>Settings</button>
          {children}
        </div>
      )}
      {!open && <Msg s={state} />}

      {open && (
        <form action={action} className="mt-5 space-y-5 border-t border-line pt-5">
          <input type="hidden" name="key" value={m.key} />
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" name="enabled" defaultChecked={m.enabled} /> Offer this at checkout
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor={id("min")}>Only for orders from (₹)</label>
              <input id={id("min")} name="minOrder" type="number" min={0} className="input" defaultValue={m.minOrder ?? ""} placeholder="No minimum" />
            </div>
            <div>
              <label className="label" htmlFor={id("max")}>Only for orders up to (₹)</label>
              <input id={id("max")} name="maxOrder" type="number" min={0} className="input" defaultValue={m.maxOrder ?? ""} placeholder="No maximum" />
              {m.key === "COD" && <p className="mt-1 text-xs text-muted">Many shops cap cash on delivery (e.g. ₹25,000) to limit refused parcels.</p>}
            </div>
          </div>

          {m.key === "UPI" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor={id("upi")}>Shop’s UPI ID</label>
                <input id={id("upi")} name="upiId" className="input font-mono" maxLength={120} defaultValue={m.upiId ?? ""} placeholder="shopname@okhdfcbank" autoComplete="off" />
                <p className="mt-1 text-xs text-muted">Customers get this ID, a QR code and a button that opens their UPI app with the amount filled in. Leave it empty to send payment details by phone instead.</p>
              </div>
              <div>
                <label className="label" htmlFor={id("payee")}>Name shown in the UPI app</label>
                <input id={id("payee")} name="payeeName" className="input" maxLength={60} defaultValue={m.payeeName ?? ""} placeholder="GUJ Patolas" />
              </div>
            </div>
          )}

          {m.key === "RAZORPAY" && (
            <div className="space-y-4">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="abroad" defaultChecked={m.abroad} /> Also offer it for orders outside India
                <span className="text-xs text-muted">(international cards must be switched on in your Razorpay account)</span>
              </label>
              <fieldset disabled={!canEditKeys} className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="label" htmlFor={id("kid")}>Key id</label>
                  <input id={id("kid")} name="keyId" className="input font-mono" maxLength={60} defaultValue={m.keyId ?? ""} placeholder="rzp_live_…" autoComplete="off" spellCheck={false} />
                </div>
                <div>
                  <label className="label" htmlFor={id("ksec")}>Key secret</label>
                  <input id={id("ksec")} name="keySecret" type="password" className="input font-mono" maxLength={64} placeholder={m.hasSecret ? "Saved (leave empty to keep)" : "Paste the key secret"} autoComplete="new-password" spellCheck={false} />
                </div>
                <div>
                  <label className="label" htmlFor={id("wsec")}>Webhook secret</label>
                  <input id={id("wsec")} name="webhookSecret" type="password" className="input font-mono" maxLength={64} placeholder={m.hasWebhook ? "Saved (leave empty to keep)" : "The secret you set on the webhook"} autoComplete="new-password" spellCheck={false} />
                </div>
              </fieldset>
              <div className="rounded-lg bg-ink/[0.03] p-3 text-xs text-muted">
                {!canEditKeys && <p className="mb-2 font-medium text-ink">Only a Super Admin can change the keys.</p>}
                <p>Keys: Razorpay Dashboard → Account &amp; Settings → API Keys. Secrets are stored encrypted and are never shown again.</p>
                <p className="mt-1">Webhook: Razorpay Dashboard → Webhooks → Add. URL <span className="font-mono text-ink select-all">{webhookUrl}</span>, events <span className="font-mono">payment.captured</span> and <span className="font-mono">order.paid</span>, and paste the same secret here.</p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button className="btn btn-gold btn-sm" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpen(false)}>Close</button>
          </div>
          <Msg s={state} />
        </form>
      )}

      {m.key === "RAZORPAY" && m.hasSecret && (
        <form action={testAction} className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4 text-xs text-muted">
          <button className="btn btn-outline btn-sm" disabled={testing}>{testing ? "Testing…" : "Test connection"}</button>
          {m.checkedAt && <span>Last checked {m.checkedAt}</span>}
          <div className="w-full"><Msg s={testState} /></div>
        </form>
      )}
    </div>
  );
}
