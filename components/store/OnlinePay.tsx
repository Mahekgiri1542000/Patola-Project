"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { confirmPayment, payOrder } from "@/app/(store)/checkout/payment";
import type { PayStart } from "@/lib/payment-gateways";
import { usePrefs } from "@/components/prefs/PrefsProvider";
import { formatINR } from "@/lib/format";

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayCtor = new (opts: Record<string, unknown>) => { open: () => void; on: (ev: string, cb: () => void) => void };
declare global {
  interface Window { Razorpay?: RazorpayCtor }
}

const SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";
let loading: Promise<boolean> | null = null;
/** Razorpay's script, loaded once, only when someone is about to pay. */
function loadRazorpay(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  loading ??= new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve(!!window.Razorpay);
    s.onerror = () => { loading = null; resolve(false); };
    document.body.appendChild(s);
  });
  return loading;
}

type Status = "idle" | "opening" | "checking" | "done" | "cancelled" | "failed";

/**
  "Pay online" through Razorpay's payment window. With `start` (straight after placing the order) the window
  opens by itself; otherwise the button asks the server to start a payment for the order.
*/
export function OnlinePay({ orderId, total, start, error }: { orderId: string; total: number; start?: PayStart; error?: string }) {
  const { t } = usePrefs();
  const router = useRouter();
  const [status, setStatus] = useState<Status>(error ? "failed" : "idle");
  const [message, setMessage] = useState(error);
  const [test, setTest] = useState(start?.test ?? false);
  const opened = useRef(false);

  const open = async (given?: PayStart) => {
    setStatus("opening");
    setMessage(undefined);
    const s = given ?? (await payOrder(orderId));
    if ("error" in s) { setStatus("failed"); setMessage(s.error); return; }
    setTest(s.test);
    if (!(await loadRazorpay()) || !window.Razorpay) { setStatus("failed"); setMessage(t("checkout.errGateway")); return; }
    const rzp = new window.Razorpay({
      key: s.keyId,
      amount: s.amount,
      currency: "INR",
      order_id: s.rzpOrderId,
      name: s.store,
      description: s.orderNumber,
      prefill: s.prefill,
      notes: { orderNumber: s.orderNumber },
      theme: { color: "#7a1a22" },
      handler: async (resp: RazorpayResponse) => {
        setStatus("checking");
        const r = await confirmPayment(orderId, resp);
        if ("ok" in r) { setStatus("done"); router.refresh(); }
        else { setStatus("failed"); setMessage(r.error); }
      },
      modal: { ondismiss: () => setStatus((st) => (st === "checking" || st === "done" ? st : "cancelled")) },
    });
    rzp.on("payment.failed", () => setMessage(t("pay.cancelled")));
    rzp.open();
    setStatus("idle");
  };

  // Straight after checkout: open the payment window once, without another click.
  useEffect(() => {
    if (start && !opened.current) {
      opened.current = true;
      void open(start);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (status === "done") return <p className="alert-ok" role="status">{t("pay.done")}</p>;
  return (
    <div className="space-y-3" aria-live="polite">
      {status === "checking" ? (
        <p className="text-sm text-muted">{t("pay.checking")}</p>
      ) : (
        <button type="button" className="btn btn-primary" disabled={status === "opening"} onClick={() => open()}>
          {status === "opening" ? t("pay.opening") : t("pay.now", { amt: formatINR(total) })}
        </button>
      )}
      {status === "cancelled" && !message && <p className="text-sm text-muted">{t("pay.cancelled")}</p>}
      {message && <p className={status === "failed" ? "alert-error" : "text-sm text-muted"}>{message}</p>}
      {test && <p className="font-mono text-[10px] tracking-[0.12em] text-muted uppercase">{t("pay.test")}</p>}
    </div>
  );
}
