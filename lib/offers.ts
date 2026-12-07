/*
  Automatic offers (no code needed), managed in Admin → Offers. Pure functions: the server uses them
  when placing the order (with prices from the database) and to show previews.

  BOGO  Buy X, get Y at P% off (100 = free). Pieces are sorted by price, dearest first; in every group of
        X + Y pieces the Y cheapest are discounted, so the shop never gives away a dearer piece.
  BULK  Buy at least X pieces (of the offer's products): P% off those pieces.
  CART  Spend at least ₹M on the offer's products: P% or ₹A off.

  Only one offer applies per order: the one that saves the customer most. Coupons still apply on top.
*/

export type OfferRule = {
  id: string;
  name: string;
  type: string; // BOGO | BULK | CART
  buyQty: number;
  getQty: number;
  percent: number;
  amountOff: number | null;
  minSubtotal: number;
  categoryId: string | null;
  productId: string | null;
};

export type OfferLine = { productId: string; categoryId: string; price: number; quantity: number };

export const OFFER_TYPES = ["BOGO", "BULK", "CART"] as const;

const inScope = (o: OfferRule, l: OfferLine) => (o.productId ? l.productId === o.productId : o.categoryId ? l.categoryId === o.categoryId : true);
const pct = (amount: number, p: number) => Math.round((amount * p) / 100);

/** What one offer saves on these lines (0 when it doesn't apply). */
export function offerDiscount(o: OfferRule, lines: OfferLine[]): number {
  const mine = lines.filter((l) => inScope(o, l));
  const pieces = mine.reduce((n, l) => n + l.quantity, 0);
  const value = mine.reduce((n, l) => n + l.price * l.quantity, 0);
  if (!pieces) return 0;
  if (o.type === "BOGO") {
    const group = o.buyQty + o.getQty;
    if (o.buyQty < 1 || o.getQty < 1 || pieces < group) return 0;
    const units = mine.flatMap((l) => Array.from({ length: l.quantity }, () => l.price)).sort((a, b) => b - a);
    let off = 0;
    for (let start = 0; start + group <= units.length; start += group) {
      for (let k = start + o.buyQty; k < start + group; k++) off += pct(units[k], o.percent);
    }
    return Math.min(off, value);
  }
  if (o.type === "BULK") return pieces >= o.buyQty ? Math.min(pct(value, o.percent), value) : 0;
  if (o.type === "CART") {
    if (value < o.minSubtotal) return 0;
    return Math.min(o.amountOff ?? pct(value, o.percent), value);
  }
  return 0;
}

/** The offer that saves most, or null. */
export function bestOffer(offers: OfferRule[], lines: OfferLine[]): { offer: OfferRule; discount: number } | null {
  let best: { offer: OfferRule; discount: number } | null = null;
  for (const o of offers) {
    const d = offerDiscount(o, lines);
    if (d > 0 && (!best || d > best.discount)) best = { offer: o, discount: d };
  }
  return best;
}

type Tr = (key: string, vars?: Record<string, string | number>) => string;

/** Customer wording, e.g. "Buy 2, get 1 free" or "₹2,000 off orders above ₹40,000". */
export function offerLabel(o: Pick<OfferRule, "type" | "buyQty" | "getQty" | "percent" | "amountOff" | "minSubtotal">, t: Tr, money: (n: number) => string) {
  if (o.type === "BOGO") {
    return o.percent >= 100 ? t("offer.bogoFree", { buy: o.buyQty, get: o.getQty }) : t("offer.bogoPct", { buy: o.buyQty, get: o.getQty, n: o.percent });
  }
  if (o.type === "BULK") return t("offer.bulk", { n: o.percent, qty: o.buyQty });
  const off = o.amountOff ? money(o.amountOff) : `${o.percent}%`;
  return o.minSubtotal > 0 ? t("offer.cartAbove", { off, min: money(o.minSubtotal) }) : t("offer.cart", { off });
}

/** English wording (admin screens and the English dictionary use the same text). */
export const OFFER_EN: Record<string, string> = {
  "offer.bogoFree": "Buy {buy}, get {get} free",
  "offer.bogoPct": "Buy {buy}, get {get} at {n}% off",
  "offer.bulk": "{n}% off when you buy {qty} or more",
  "offer.cartAbove": "{off} off orders above {min}",
  "offer.cart": "{off} off your order",
};
export const tEn: Tr = (key, vars = {}) => (OFFER_EN[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
