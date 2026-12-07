/*
  Payment methods: which ones a customer is offered. Pure functions, shared by the checkout (what it shows)
  and the server (which checks the choice again when the order is placed). No server-only imports here.

  The admin switches methods on and off in Admin → Payments (PaymentMethod rows). Where they apply:
    COD       cash on delivery: India and abroad, but only in shipping zones that allow it
    UPI       manual UPI / bank transfer: India only
    LINK      a payment link the team emails: orders outside India only
    RAZORPAY  online payment through Razorpay: India, and abroad too if the admin ticks it
  Each can also have a minimum and maximum order total (e.g. cash on delivery only up to ₹25,000).
*/

export const PAY_METHODS = ["RAZORPAY", "UPI", "COD", "LINK"] as const;
export type PayMethod = (typeof PAY_METHODS)[number];

export type MethodRule = { enabled: boolean; minOrder: number | null; maxOrder: number | null; abroad?: boolean };
/** What the checkout needs to know. Nothing secret: built by publicPayConfig on the server. */
export type PayConfig = {
  rules: Record<PayMethod, MethodRule>;
  /** The shop's UPI ID, shown after ordering with UPI (null: the team sends details by phone). */
  upi: { id: string; payee: string } | null;
};

/** How the shop worked before Admin → Payments existed: COD, UPI and payment links on, no online gateway. */
export const DEFAULT_RULES: Record<PayMethod, MethodRule> = {
  COD: { enabled: true, minOrder: null, maxOrder: null },
  UPI: { enabled: true, minOrder: null, maxOrder: null },
  LINK: { enabled: true, minOrder: null, maxOrder: null },
  RAZORPAY: { enabled: false, minOrder: null, maxOrder: null, abroad: false },
};

const inRange = (r: MethodRule, total: number) => (r.minOrder === null || total >= r.minOrder) && (r.maxOrder === null || total <= r.maxOrder);

/** Methods that can be used for this destination, ignoring the order amount. */
export function methodsWhere(cfg: PayConfig, zone: { codAllowed: boolean }, country: string): PayMethod[] {
  const india = country === "IN";
  return PAY_METHODS.filter((m) => {
    const r = cfg.rules[m];
    if (!r.enabled) return false;
    if (m === "COD") return zone.codAllowed;
    if (m === "UPI") return india;
    if (m === "LINK") return !india;
    return india || !!r.abroad;
  });
}

/** Methods offered for this destination and order total, in the order they're shown. */
export function methodsFor(cfg: PayConfig, zone: { codAllowed: boolean }, country: string, total: number): PayMethod[] {
  return methodsWhere(cfg, zone, country).filter((m) => inRange(cfg.rules[m], total));
}

/** Translation key part for a payment method, e.g. orders.cod / msg.online. */
export const payKey = (method: string) => (method === "COD" ? "cod" : method === "LINK" ? "link" : method === "RAZORPAY" ? "online" : "upi");

/** English name, for the admin. */
export const PAY_LABEL: Record<string, string> = {
  COD: "Cash on delivery",
  UPI: "UPI / bank transfer",
  LINK: "Payment link",
  RAZORPAY: "Razorpay (online)",
};

/** A upi:// link that opens the customer's UPI app with the amount filled in. */
export function upiLink(upi: { id: string; payee: string }, amount: number, note: string) {
  // Some UPI apps don't decode %40, so the @ in the UPI ID stays as it is.
  const q = Object.entries({ pa: upi.id, pn: upi.payee, am: amount.toFixed(2), cu: "INR", tn: note })
    .map(([k, v]) => `${k}=${encodeURIComponent(v).replace(/%40/g, "@")}`)
    .join("&");
  return `upi://pay?${q}`;
}

/** Razorpay keys say which mode they're in. */
export const razorpayMode = (keyId: string | null | undefined) => (keyId?.startsWith("rzp_live_") ? "live" : keyId?.startsWith("rzp_test_") ? "test" : null);
