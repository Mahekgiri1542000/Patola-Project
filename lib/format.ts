const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export const formatINR = (n: number) => inr.format(n);

export const formatDate = (d: Date) =>
  new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(d);

export const formatDateTime = (d: Date) =>
  new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(d);

export function slugify(s: string) {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .slice(0, 80);
}

export function parseImages(json: string): string[] {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export const ORDER_STATUSES = ["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"] as const;
export const PAYMENT_STATUSES = ["UNPAID", "PAID", "PARTLY_REFUNDED", "REFUNDED"] as const;
export const WEAVES = ["Single Ikat", "Double Ikat", "Semi Double Ikat", "Bandhani", "Kutchi Weave"] as const;

export function discountPct(price: number, compareAt?: number | null) {
  if (!compareAt || compareAt <= price) return 0;
  return Math.round(((compareAt - price) / compareAt) * 100);
}

export const SHIPMENT_STATUSES = ["SHIPPED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "EXCEPTION", "RETURNED"] as const;
export const SHIPMENT_LABELS: Record<string, string> = {
  SHIPPED: "Picked up by courier",
  IN_TRANSIT: "In transit",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  EXCEPTION: "Delivery issue",
  RETURNED: "Returned to us",
};
export const COURIERS = ["Delhivery", "Blue Dart", "DTDC", "India Post", "Ekart", "Xpressbees", "Shiprocket", "Other"] as const;

export const RETURN_STATUSES = ["REQUESTED", "APPROVED", "RECEIVED", "REFUNDED", "REJECTED"] as const;

/**
  Where a return or refund request can go next. Refunded and rejected are final.
  A cancellation refund (type CANCEL) is created already approved and can only be refunded: the order is
  cancelled and the money was paid, so it can't be rejected and there's nothing to receive back.
*/
export function nextReturnStatuses(type: string, status: string): string[] {
  if (type === "CANCEL") return status === "APPROVED" ? ["REFUNDED"] : [];
  const next: Record<string, string[]> = { REQUESTED: ["APPROVED", "REJECTED"], APPROVED: ["RECEIVED", "REFUNDED", "REJECTED"], RECEIVED: ["REFUNDED"] };
  return next[status] ?? [];
}
export const RETURN_REASONS = [
  "Received a damaged or defective piece",
  "Received the wrong item",
  "Colour or weave differs from the photos",
  "Changed my mind",
  "Other",
] as const;
export const CANCEL_REASONS = ["Ordered by mistake", "Found a better price", "Delivery takes too long", "Changed my mind", "Other"] as const;
export const RETURN_WINDOW_DAYS = 7;

/** The last moment a delivered order can be returned, or null if it isn't delivered. */
export function returnDeadline(o: { status: string; deliveredAt: Date | null; updatedAt: Date }) {
  if (o.status !== "DELIVERED") return null;
  return new Date((o.deliveredAt ?? o.updatedAt).getTime() + RETURN_WINDOW_DAYS * 86_400_000);
}

/** Rupees off for a coupon on an eligible amount. */
export function couponDiscount(c: { type: string; value: number; maxDiscount: number | null }, eligible: number) {
  const raw = c.type === "PERCENT" ? Math.floor((eligible * c.value) / 100) : c.value;
  return Math.max(0, Math.min(raw, c.maxDiscount ?? Infinity, eligible));
}

export function describeCoupon(c: { type: string; value: number; minSubtotal: number; maxDiscount: number | null }) {
  const off = c.type === "PERCENT" ? `${c.value}% off` : `${formatINR(c.value)} off`;
  const parts = [off];
  if (c.minSubtotal > 0) parts.push(`on orders above ${formatINR(c.minSubtotal)}`);
  if (c.type === "PERCENT" && c.maxDiscount) parts.push(`up to ${formatINR(c.maxDiscount)}`);
  return parts.join(" ");
}
