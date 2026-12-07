import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { safeEqual, sha256 } from "./crypto";
import { formatINR, parseImages } from "./format";
import type { T } from "./i18n";

export const CHAT_COOKIE = "gp_chat";
const AGENT_QUIET_MS = 20 * 60_000; // assistant stays silent this long after a staff reply

export type ChatProduct = { name: string; slug: string; price: number; image?: string };
/** A photo or PDF in a message; served at /api/chat/file/{id}.{ext} to people in the conversation. */
export type ChatFile = { id: string; ext: "jpg" | "png" | "webp" | "pdf"; name: string; size: number };
export type ChatMeta = { products?: ChatProduct[]; files?: ChatFile[]; edited?: string }; // edited: when staff last changed the text
export type WireMessage = { id: string; sender: "VISITOR" | "BOT" | "AGENT"; body: string; meta: ChatMeta | null; createdAt: string };

export function toWire(m: { id: string; sender: string; body: string; meta: string | null; createdAt: Date }): WireMessage {
  let meta: ChatMeta | null = null;
  try {
    meta = m.meta ? JSON.parse(m.meta) : null;
  } catch {}
  return { id: m.id, sender: m.sender as WireMessage["sender"], body: m.body, meta, createdAt: m.createdAt.toISOString() };
}

/** The visitor's thread, from the httpOnly cookie. */
export async function findThread() {
  const raw = (await cookies()).get(CHAT_COOKIE)?.value;
  const [id, secret] = raw?.split(".") ?? [];
  if (!id || !secret) return null;
  const thread = await prisma.chatThread.findUnique({ where: { id } });
  if (!thread || !safeEqual(thread.tokenHash, sha256(secret))) return null;
  return thread;
}

export async function createThread(userId: string | null, page: string | null) {
  const secret = randomBytes(24).toString("base64url");
  const thread = await prisma.chatThread.create({ data: { tokenHash: sha256(secret), userId, page } });
  (await cookies()).set(CHAT_COOKIE, `${thread.id}.${secret}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return thread;
}

/**
 * The signed-in customer's conversation. Chat needs an account, so a conversation belongs to a person:
 * this browser's thread if it's theirs (a thread started before signing in is claimed), otherwise their
 * latest one, so it follows them to other devices. Another person's thread in this browser is never shown.
 */
export async function findUserThread(userId: string) {
  const own = await findThread();
  if (own?.userId === userId) return own;
  if (own && !own.userId) return prisma.chatThread.update({ where: { id: own.id }, data: { userId } });
  return prisma.chatThread.findFirst({ where: { userId }, orderBy: { lastMessageAt: "desc" } });
}

export const agentIsActive =(t: { agentActiveAt: Date | null }) =>
  !!t.agentActiveAt && Date.now() - t.agentActiveAt.getTime() < AGENT_QUIET_MS;

/* ───────────────────────── Assistant ───────────────────────── */

export const INTENTS = ["track", "ship", "returns", "budget", "care", "human"] as const;
export type Intent = (typeof INTENTS)[number];

type Reply = { body: string; meta?: ChatMeta; handoff?: boolean };

// Reply text lives in lib/i18n/dict/chat.ts ("bot.*") and comes back in the visitor's language.
const statusText = (t: T, status: string) => t(`bot.status.${status}`, status.toLowerCase());

const has = (s: string, ...words: string[]) => words.some((w) => s.includes(w));

/*
  Words that signal each intent, in English, Hindi and Gujarati (native script and the
  romanised forms people type on phones). Matched as substrings of the lower-cased message.
*/
const WORDS = {
  human: [
    "human", "person", "agent", "someone", "call me", "talk to", "speak to", "representative",
    "insaan", "kisi se baat", "baat karni", "baat karna", "baat karao", "call karo", "phone karo", "vyakti",
    "koi sathe vaat", "vaat karvi", "vaat karavo", "manas sathe",
    "किसी से बात", "व्यक्ति", "इंसान", "बात करनी", "बात करना", "बात कराओ", "फ़ोन करें", "फोन करें", "कॉल करें",
    "કોઈ સાથે વાત", "વ્યક્તિ", "માણસ", "વાત કરવી", "વાત કરાવો", "ફોન કરો", "કૉલ કરો",
  ],
  track: [
    "track", "my order", "order status", "where is my", "delivery status",
    "order kahan", "order kaha", "order kidhar", "mera order", "kab aayega", "kab aaega", "kab milega",
    "maro order", "order kya", "kyare aavse", "kyare malse",
    "ट्रैक", "मेरा ऑर्डर", "मेरा आर्डर", "ऑर्डर कहाँ", "ऑर्डर कहां", "आर्डर कहाँ", "आर्डर कहां", "ऑर्डर की स्थिति", "कब आएगा", "कब मिलेगा",
    "ટ્રેક", "મારો ઓર્ડર", "ઓર્ડર ક્યાં", "ઓર્ડરની સ્થિતિ", "ઓર્ડર સ્ટેટસ", "ક્યારે આવશે", "ક્યારે મળશે",
  ],
  returns: [
    "return", "refund", "exchange", "replace",
    "vapas", "wapas", "vapsi", "wapsi", "lautana", "badalna", "badli", "pachu", "paachu", "parat",
    "वापस", "वापसी", "रिफंड", "रिफ़ंड", "लौटा", "बदलना", "बदली",
    "પરત", "પાછું", "પાછી", "રિટર્ન", "રિફંડ", "બદલવ", "બદલી",
  ],
  ship: [
    "ship", "deliver", "dispatch", "courier", "how long", "international", "abroad",
    "kitne din", "kitna samay", "kitne dino", "kab tak", "ketla divas", "ketla din", "ketlo samay", "videsh", "bahar bhej",
    "शिपिंग", "डिलीवरी", "डिलिवरी", "कूरियर", "कितने दिन", "कितना समय", "भेजते", "विदेश",
    "શિપિંગ", "ડિલિવરી", "ડિલીવરી", "કુરિયર", "કેટલા દિવસ", "કેટલો સમય", "મોકલો છો", "વિદેશ",
  ],
  care: [
    "care", "wash", "clean", "store", "iron",
    "dhona", "dhoye", "dhulai", "saaf", "dekhbhal", "sambhal", "istri", "dhovu", "dhova", "kalji", "sachav",
    "देखभाल", "धोना", "धोएं", "धोऊँ", "धुलाई", "साफ़", "साफ", "संभाल", "सँभाल", "इस्त्री", "प्रेस",
    "કાળજી", "ધોવ", "ધોઈ", "સાફ", "સાચવ", "ઇસ્ત્રી", "ઈસ્ત્રી",
  ],
  authentic: [
    "real", "authentic", "original", "genuine", "silk mark", "certificate", "gi tag", "fake",
    "asli", "nakli", "असली", "नकली", "प्रमाणपत्र", "અસલી", "અસલ", "નકલી", "પ્રમાણપત્ર",
  ],
  payment: ["pay", "cod", "cash on", "upi", "emi", "card", "bhugtan", "भुगतान", "पेमेंट", "ચુકવણી", "પેમેન્ટ"],
  custom: ["custom", "customis", "customiz", "made to order", "bespoke", "apni pasand", "अपनी पसंद", "મનપસંદ", "પોતાની પસંદ"],
  cheap: ["sasti", "sasta", "kam daam", "kam keemat", "सस्ती", "सस्ता", "कम दाम", "સસ્તી", "સસ્તું", "ઓછી કિંમત"],
  saree: ["saree", "sari", "साड़ी", "साडी", "સાડી"],
};

// "under 25000", "below 20k", "upto ₹15,000", "बजट 20000"
const BUDGET_BEFORE = /(?:under|below|less than|upto|up to|within|max|budget|बजट|બજેટ)\s*(?:rs\.?|inr|₹)?\s*([\d,]+)\s*(k)?/;
// "25000 se kam", "20k tak", "₹15,000 तक", "20000 થી ઓછી", "15000 સુધી"
const BUDGET_AFTER =
  /([\d,]+)\s*(k)?\s*(?:rs\.?|inr|₹|rupees?|rupaye|rupiya|रुपये|रुपए|रुपया|રૂપિયા)?\s*(?:se kam|se niche|tak\b|ke andar|thi ochh?[iu]|sudhi|से कम|से नीचे|तक|के अंदर|થી ઓછ|થી નીચે|સુધી|ની અંદર)/;

async function productCards(where: Prisma.ProductWhereInput, take = 3): Promise<ChatProduct[]> {
  const rows = await prisma.product.findMany({
    where: { active: true, stock: { gt: 0 }, ...where },
    orderBy: [{ featured: "desc" }, { price: "desc" }],
    take,
    select: { name: true, slug: true, price: true, images: true },
  });
  return rows.map((r) => ({ name: r.name, slug: r.slug, price: r.price, image: parseImages(r.images)[0] }));
}

async function trackOrder(text: string, userId: string | null, t: T): Promise<Reply> {
  const number = text.match(/GP\d{6}-[A-F0-9]{6}/i)?.[0]?.toUpperCase();
  const email = text.match(/[^\s@]+@[^\s@]+\.[^\s@]+/)?.[0]?.toLowerCase();

  if (number) {
    const order = await prisma.order.findUnique({ where: { orderNumber: number }, include: { _count: { select: { items: true } } } });
    // Only reveal an order to its owner: signed in as them, or with the email used to place it.
    const allowed = order && ((userId && order.userId === userId) || (email && order.email.toLowerCase() === email));
    if (!order || !allowed) {
      return {
        body: userId ? t("bot.notOnAccount", { number }) : t("bot.needEmail", { number }),
      };
    }
    const n = order._count.items;
    const line = t("bot.orderLine", {
      number: order.orderNumber,
      items: n === 1 ? t("bot.item1") : t("bot.itemsN", { n }),
      total: formatINR(order.total),
      status: statusText(t, order.status),
    });
    return { body: [line, order.status === "SHIPPED" ? t("bot.shippedEta") : "", t("bot.seeAccount")].filter(Boolean).join(" ") };
  }

  if (userId) {
    const orders = await prisma.order.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 3 });
    if (orders.length) {
      return {
        body:
          t("bot.latest") + "\n" + orders.map((o) => `• ${o.orderNumber} · ${formatINR(o.total)} · ${statusText(t, o.status)}`).join("\n"),
      };
    }
    return { body: t("bot.noOrders") };
  }
  return { body: t("bot.askNumber") };
}

/** The assistant's reply. `t` is the visitor's language (getT), so every reply comes back translated. */
export async function assistantReply(text: string, intent: Intent | null, userId: string | null, t: T): Promise<Reply> {
  const s = text.toLowerCase();

  if (intent === "human" || has(s, ...WORDS.human)) return { handoff: true, body: t("bot.handoff") };
  // Order status is only ever revealed by trackOrder: to the signed-in owner, or with number + checkout email.
  if (intent === "track" || /GP\d{6}-[A-F0-9]{6}/i.test(text) || has(s, ...WORDS.track)) {
    return trackOrder(text, userId, t);
  }
  if (intent === "returns" || has(s, ...WORDS.returns)) return { body: t("bot.faq.returns") };
  if (intent === "ship" || has(s, ...WORDS.ship)) return { body: t("bot.faq.ship") };
  if (intent === "care" || has(s, ...WORDS.care)) return { body: t("bot.faq.care") };
  if (has(s, ...WORDS.authentic)) return { body: t("bot.faq.authentic") };
  if (has(s, ...WORDS.payment)) return { body: t("bot.faq.payment") };
  if (has(s, ...WORDS.custom)) return { body: t("bot.faq.custom") };

  // Budget: "under 25000", "below 20k", "upto ₹15,000", "25000 se kam", "20000 तक", "15000 સુધી", "sasti saree"
  const budget = s.match(BUDGET_BEFORE) ?? s.match(BUDGET_AFTER);
  if (intent === "budget" || budget || has(s, ...WORDS.cheap)) {
    const max = budget ? Number(budget[1].replace(/,/g, "")) * (budget[2] ? 1000 : 1) : 25000;
    const sareeOnly = intent === "budget" || has(s, ...WORDS.saree);
    const products = await productCards({ price: { lte: max }, ...(sareeOnly && { category: { slug: "patola-sarees" } }) });
    if (products.length) return { body: t(sareeOnly ? "bot.budgetSarees" : "bot.budgetPieces", { amount: formatINR(max) }), meta: { products } };
    const nearest = await productCards(sareeOnly ? { category: { slug: "patola-sarees" } } : {}, 2);
    return { body: t("bot.nearest"), meta: { products: nearest.reverse() } };
  }

  if (/^(?:(?:hi|hello|hey|namaste|namaskar|kem cho|jai shri krishna|ram ram)\b|नमस्ते|नमस्कार|प्रणाम|राम राम|નમસ્તે|નમસ્કાર|કેમ છો|જય શ્રી કૃષ્ણ)/.test(s)) {
    return { body: t("bot.greeting") };
  }

  // Product search on meaningful words
  const words = s.match(/[a-z]{4,}/g)?.filter((w) => !["what", "have", "with", "show", "want", "need", "looking", "your", "from", "please", "some", "there", "that", "this"].includes(w)) ?? [];
  if (words.length) {
    const products = await productCards({
      OR: words.slice(0, 5).flatMap((w) => [{ name: { contains: w } }, { color: { contains: w } }, { weave: { contains: w } }, { category: { name: { contains: w } } }]),
    });
    if (products.length) return { body: t("bot.found"), meta: { products } };
  }

  return { handoff: true, body: t("bot.fallback") };
}
