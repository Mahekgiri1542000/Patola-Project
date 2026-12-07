import { z } from "zod";
import { CANCEL_REASONS, COURIERS, ORDER_STATUSES, PAYMENT_STATUSES, RETURN_REASONS, RETURN_STATUSES, SHIPMENT_STATUSES } from "./format";

const email = z.string().trim().toLowerCase().email("Enter a valid email").max(120);

export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .max(128)
  .regex(/[a-z]/i, "Password needs a letter")
  .regex(/\d/, "Password needs a number");

export const loginSchema = z.object({ email, password: z.string().min(1).max(128) });

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(80),
  email,
  password: passwordSchema,
});

export const totpCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^(\d{6}|[A-Z0-9]{10})$/, "Enter the 6-digit code or a backup code");

export const cartItemsSchema = z
  .array(z.object({ productId: z.string().cuid(), quantity: z.number().int().min(1).max(10) }))
  .min(1, "Your cart is empty")
  .max(30);

/** Phone as typed abroad, e.g. "+1 (415) 555-0100" → "+14155550100". */
export const intlPhone = (p: string) => p.replace(/[\s().-]/g, "");

// India: 10-digit mobile and 6-digit PIN code. Abroad: an international number (+ country code) and a postal code.
export const checkoutSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    email,
    country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).default("IN"),
    phone: z.string().trim().max(24),
    address: z.string().trim().min(8, "Enter your full address").max(300),
    city: z.string().trim().min(2).max(60),
    state: z.string().trim().max(60).default(""),
    pincode: z.string().trim().max(12),
    notes: z.string().trim().max(300).optional(),
    paymentMethod: z.enum(["COD", "UPI", "LINK", "RAZORPAY"]),
    coupon: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,24}$/).optional(),
    items: cartItemsSchema,
  })
  .superRefine((d, ctx) => {
    const india = d.country === "IN";
    if (india ? !/^[6-9]\d{9}$/.test(d.phone) : !/^\+[1-9]\d{6,14}$/.test(intlPhone(d.phone))) {
      ctx.addIssue({ code: "custom", path: ["phone"], message: "Enter a valid mobile number" });
    }
    if (india ? !/^\d{6}$/.test(d.pincode) : !/^[A-Za-z0-9][A-Za-z0-9 -]{1,10}$/.test(d.pincode)) {
      ctx.addIssue({ code: "custom", path: ["pincode"], message: "Enter a valid postal code" });
    }
    if (india && d.state.length < 2) ctx.addIssue({ code: "custom", path: ["state"], message: "Choose your state" });
  })
  .transform((d) => (d.country === "IN" ? d : { ...d, phone: intlPhone(d.phone), pincode: d.pincode.toUpperCase() }));

const imageUrl = z.string().regex(/^(\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)|https:\/\/[^\s"'<>]+)$/, "Invalid image URL");

export const productSchema = z.object({
  id: z.string().cuid().optional(),
  name: z.string().trim().min(3).max(140),
  slug: z.string().trim().max(80).regex(/^[a-z0-9-]*$/, "Slug: lowercase letters, numbers, hyphens").optional(),
  sku: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9-_]+$/, "SKU: letters, numbers, - and _"),
  description: z.string().trim().min(10).max(5000),
  price: z.coerce.number().int().min(1).max(10_000_000),
  compareAtPrice: z.coerce.number().int().min(0).max(10_000_000).optional(),
  stock: z.coerce.number().int().min(0).max(100_000),
  weave: z.string().trim().max(40).optional(),
  fabric: z.string().trim().max(60).optional(),
  color: z.string().trim().max(60).optional(),
  categoryId: z.string().cuid("Pick a category"),
  featured: z.boolean(),
  active: z.boolean(),
  images: z.array(imageUrl).max(8),
});

/** A bundle's parts or a group's products, as sent by the product form. */
export const componentsSchema = z
  .array(z.object({ productId: z.string().cuid(), quantity: z.coerce.number().int().min(1).max(20) }))
  .max(20)
  .refine((a) => new Set(a.map((c) => c.productId)).size === a.length, "Each product once");

export const categorySchema = z.object({
  id: z.string().cuid().optional(),
  name: z.string().trim().min(2).max(60),
  slug: z.string().trim().max(60).regex(/^[a-z0-9-]*$/).optional(),
  description: z.string().trim().max(300).optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

export const orderUpdateSchema = z.object({
  id: z.string().cuid(),
  status: z.enum(ORDER_STATUSES),
  paymentStatus: z.enum(PAYMENT_STATUSES),
});

export const couponCodeSchema = z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,24}$/, "Codes use 3-24 letters, numbers, - or _");

const optDate = z
  .string()
  .optional()
  .transform((v, ctx) => {
    if (!v) return null;
    const d = new Date(v);
    if (isNaN(d.getTime())) {
      ctx.addIssue({ code: "custom", message: "Invalid date" });
      return z.NEVER;
    }
    return d;
  });

export const couponSchema = z
  .object({
    id: z.string().cuid().optional(),
    code: couponCodeSchema,
    description: z.string().trim().max(160).optional(),
    type: z.enum(["PERCENT", "FIXED"]),
    value: z.coerce.number().int().min(1),
    minSubtotal: z.coerce.number().int().min(0).max(10_000_000).default(0),
    maxDiscount: z.coerce.number().int().min(1).max(10_000_000).optional(),
    startsAt: optDate,
    endsAt: optDate,
    usageLimit: z.coerce.number().int().min(1).max(1_000_000).optional(),
    perCustomerLimit: z.coerce.number().int().min(1).max(100).optional(),
    categoryId: z.string().cuid().optional(),
    showOnProduct: z.boolean(),
    active: z.boolean(),
  })
  .refine((c) => c.type !== "PERCENT" || c.value <= 90, { message: "A percentage coupon can be at most 90%", path: ["value"] })
  .refine((c) => c.type !== "FIXED" || c.value <= 1_000_000, { message: "Amount too large", path: ["value"] })
  .refine((c) => !c.startsAt || !c.endsAt || c.endsAt > c.startsAt, { message: "End date must be after the start date", path: ["endsAt"] });

export const offerSchema = z
  .object({
    id: z.string().cuid().optional(),
    name: z.string().trim().min(2, "Give the offer a name").max(60),
    type: z.enum(["BOGO", "BULK", "CART"]),
    buyQty: z.coerce.number().int().min(1).max(20).default(1),
    getQty: z.coerce.number().int().min(1).max(20).default(1),
    percent: z.coerce.number().int().min(1, "At least 1%").max(100).default(100),
    amountOff: z.coerce.number().int().min(1).max(1_000_000).optional(),
    minSubtotal: z.coerce.number().int().min(0).max(10_000_000).default(0),
    scope: z.enum(["all", "category", "product"]).default("all"),
    categoryId: z.string().cuid().optional(),
    productId: z.string().cuid().optional(),
    startsAt: optDate,
    endsAt: optDate,
    showOnProduct: z.boolean(),
    active: z.boolean(),
  })
  .refine((o) => o.type === "BOGO" || (o.type === "CART" && o.amountOff) || o.percent <= 90, { message: "At most 90% off", path: ["percent"] })
  .refine((o) => o.type !== "BULK" || o.buyQty >= 2, { message: "A quantity offer needs at least 2 pieces", path: ["buyQty"] })
  .refine((o) => o.scope !== "category" || o.categoryId, { message: "Choose the category", path: ["categoryId"] })
  .refine((o) => o.scope !== "product" || o.productId, { message: "Choose the product", path: ["productId"] })
  .refine((o) => !o.startsAt || !o.endsAt || o.endsAt > o.startsAt, { message: "End date must be after the start date", path: ["endsAt"] });

export const shipmentSchema = z.object({
  id: z.string().cuid(),
  courier: z.enum(COURIERS),
  trackingNumber: z.string().trim().min(4).max(40).regex(/^[A-Za-z0-9-]+$/, "Tracking number: letters, numbers and -"),
  trackingUrl: z.string().trim().max(300).regex(/^https:\/\/[^\s"'<>]+$/, "Tracking link must start with https://").optional(),
});

export const shipmentEventSchema = z.object({
  id: z.string().cuid(),
  status: z.enum(SHIPMENT_STATUSES),
  location: z.string().trim().max(80).optional(),
  note: z.string().trim().max(200).optional(),
  occurredAt: optDate,
});

export const returnRequestSchema = z.object({
  orderId: z.string().cuid(),
  type: z.enum(["RETURN", "CANCEL"]),
  reason: z.enum([...RETURN_REASONS, ...CANCEL_REASONS] as [string, ...string[]], { message: "Choose a reason" }),
  details: z.string().trim().max(600).optional(),
});

export const returnUpdateSchema = z.object({
  id: z.string().cuid(),
  status: z.enum(RETURN_STATUSES),
  refundAmount: z.coerce.number().int().min(0).max(10_000_000).optional(),
  refundRef: z.string().trim().max(60).optional(),
  adminNote: z.string().trim().max(400).optional(),
  restock: z.boolean(),
});

/** Turn "" into undefined so optional fields validate cleanly. */
export function formToObject(fd: FormData) {
  const o: Record<string, string | undefined> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") o[k] = v.trim() === "" ? undefined : v;
  return o;
}
