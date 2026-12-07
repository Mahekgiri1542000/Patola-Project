/*
  Shipping zones and charges. Pure functions, shared by the checkout (live preview) and the server
  (which recalculates everything when the order is placed). No server-only imports here.

  A zone lists ISO country codes; "*" means "every country not listed in another zone".
  Charge = fee for the first piece + perExtraItem for each further piece, or free when the bag
  (before coupons) reaches freeAbove. Amounts are whole rupees.
*/

export const ANYWHERE = "*";

export type Zone = {
  id: string;
  name: string;
  countries: string[];
  fee: number;
  perExtraItem: number;
  freeAbove: number | null;
  minDays: number;
  maxDays: number;
  codAllowed: boolean;
};

export type PayMethod = "COD" | "UPI" | "LINK";

/** Countries offered at checkout and in the zone editor. India first, then the usual export markets. */
export const COUNTRIES = [
  "IN",
  "AE", "SA", "QA", "KW", "OM", "BH",
  "US", "CA", "GB", "IE", "AU", "NZ", "SG", "MY", "HK", "JP",
  "DE", "FR", "NL", "BE", "IT", "ES", "PT", "CH", "AT", "SE", "NO", "DK", "FI", "PL",
  "NP", "BD", "LK", "MV", "MU", "ZA", "KE", "TZ", "UG", "NG",
  "FJ", "TT", "GY", "SR", "ID", "TH", "PH", "IL",
] as const;
export const isCountry = (c: string) => (COUNTRIES as readonly string[]).includes(c);

/** Country name in the visitor's language (falls back to the code). */
export function countryName(code: string, lang = "en") {
  try {
    return new Intl.DisplayNames([lang, "en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function parseCountries(json: string | null | undefined): string[] {
  try {
    const v = JSON.parse(json ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Used only when no zone has been set up at all: India, free, cash on delivery (how the shop worked before zones). */
export const FALLBACK_ZONE: Zone = { id: "fallback", name: "India", countries: ["IN"], fee: 0, perExtraItem: 0, freeAbove: null, minDays: 3, maxDays: 7, codAllowed: true };

/** The zone for a country: one that names it, else the "rest of the world" zone. Zones must be active ones. */
export function zoneFor(zones: Zone[], country: string): Zone | null {
  if (zones.length === 0) return country === "IN" ? FALLBACK_ZONE : null;
  return zones.find((z) => z.countries.includes(country)) ?? (country === "IN" ? null : zones.find((z) => z.countries.includes(ANYWHERE)) ?? null);
}

export function shippingFee(zone: Zone, subtotal: number, pieces: number) {
  if (pieces <= 0) return 0;
  if (zone.freeAbove !== null && subtotal >= zone.freeAbove) return 0;
  return zone.fee + zone.perExtraItem * Math.max(0, pieces - 1);
}

/** Payment methods for a destination: UPI only in India; abroad the shop sends a payment link. COD where the zone allows it. */
export function methodsFor(zone: Zone, country: string): PayMethod[] {
  const m: PayMethod[] = [];
  if (zone.codAllowed) m.push("COD");
  m.push(country === "IN" ? "UPI" : "LINK");
  return m;
}

/** Translation key for a payment method, e.g. orders.cod / msg.link. */
export const payKey = (method: string) => (method === "COD" ? "cod" : method === "LINK" ? "link" : "upi");

/** Every destination the shop can deliver to with these zones. */
export function shippableCountries(zones: Zone[]): string[] {
  if (zones.length === 0) return ["IN"];
  if (zones.some((z) => z.countries.includes(ANYWHERE))) return COUNTRIES.filter((c) => zoneFor(zones, c));
  return COUNTRIES.filter((c) => zones.some((z) => z.countries.includes(c)));
}
