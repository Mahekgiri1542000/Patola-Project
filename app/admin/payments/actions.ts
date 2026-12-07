"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { isSuper } from "@/lib/permissions";
import { encrypt } from "@/lib/crypto";
import { razorpayKeys, testRazorpay } from "@/lib/payment-gateways";
import { DEFAULT_RULES, PAY_LABEL, PAY_METHODS, razorpayMode, type PayMethod } from "@/lib/payments";
import type { AdminFormState } from "../actions";

const amount = z.union([z.literal(""), z.coerce.number({ message: "Enter an amount in rupees" }).int("Whole rupees only").min(0, "Can't be negative").max(10_000_000)])
  .transform((v) => (v === "" ? null : v));

const base = z
  .object({ key: z.enum(PAY_METHODS), minOrder: amount, maxOrder: amount })
  .refine((v) => v.minOrder === null || v.maxOrder === null || v.maxOrder >= v.minOrder, { message: "The maximum can't be lower than the minimum." });

const upiSchema = z.object({
  upiId: z.union([z.literal(""), z.string().regex(/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/, "That doesn't look like a UPI ID (e.g. shopname@okhdfcbank).")]),
  payeeName: z.string().trim().max(60, "Keep the name under 60 characters"),
});

const keyId = z.string().regex(/^rzp_(test|live)_[A-Za-z0-9]{8,32}$/, "A Razorpay key id starts with rzp_test_ or rzp_live_.");
const secret = (what: string) => z.string().regex(/^[A-Za-z0-9_\-]{8,64}$/, `That doesn't look like a Razorpay ${what}.`);

const revalidate = () => {
  revalidatePath("/admin/payments");
  revalidatePath("/checkout");
};

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function savePaymentMethod(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const me = await requirePermission("payments");
  const parsed = base.safeParse({ key: fd.get("key"), minOrder: text(fd, "minOrder"), maxOrder: text(fd, "maxOrder") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { key, minOrder, maxOrder } = parsed.data;
  const enabled = fd.get("enabled") === "on";
  const current = await prisma.paymentMethod.findUnique({ where: { key } });
  const data: Record<string, unknown> = { enabled, minOrder, maxOrder };
  const notes: string[] = [];

  if (key === "UPI") {
    const u = upiSchema.safeParse({ upiId: text(fd, "upiId"), payeeName: text(fd, "payeeName") });
    if (!u.success) return { error: u.error.issues[0].message };
    data.upiId = u.data.upiId || null;
    data.payeeName = u.data.payeeName || null;
  }

  if (key === "RAZORPAY") {
    data.abroad = fd.get("abroad") === "on";
    const newKeyId = text(fd, "keyId");
    const newSecret = text(fd, "keySecret");
    const newWebhook = text(fd, "webhookSecret");
    const changingKeys = (!!newKeyId && newKeyId !== current?.keyId) || !!newSecret || !!newWebhook;
    // Keys decide whose bank account the money goes to, so only Super Admins can change them.
    if (changingKeys && !isSuper(me.permissions)) return { error: "Only a Super Admin can change the Razorpay keys." };
    if (changingKeys) {
      const id = newKeyId || current?.keyId || "";
      const k = keyId.safeParse(id);
      if (!k.success) return { error: k.error.issues[0].message };
      if (id !== current?.keyId && !newSecret) return { error: "A new key id needs its key secret too." };
      if (newSecret) {
        const s = secret("key secret").safeParse(newSecret);
        if (!s.success) return { error: s.error.issues[0].message };
        // Try the keys before saving them, so a typo doesn't break checkout.
        const test = await testRazorpay({ keyId: id, keySecret: newSecret });
        if (test && !test.network) return { error: `Razorpay didn't accept these keys: ${test.error}` };
        if (test) notes.push(`Saved, but they couldn't be checked: ${test.error}`);
        else data.checkedAt = new Date();
        data.keySecretEnc = encrypt(newSecret);
      }
      if (newWebhook) {
        const w = secret("webhook secret").safeParse(newWebhook);
        if (!w.success) return { error: w.error.issues[0].message };
        data.webhookSecEnc = encrypt(newWebhook);
      }
      data.keyId = id;
      if (razorpayMode(id) === "test" && enabled) notes.push("Test keys: customers can't really pay until you switch to live keys.");
    }
    if (enabled && !(data.keySecretEnc || current?.keySecretEnc)) return { error: "Save the Razorpay key id and secret before switching online payment on." };
    if (enabled && !(data.webhookSecEnc || current?.webhookSecEnc)) notes.push("Tip: add the webhook secret too, so payments are confirmed even if a customer closes the browser too soon.");
  }

  if (current) await prisma.paymentMethod.update({ where: { key }, data });
  else await prisma.paymentMethod.create({ data: { key, abroad: DEFAULT_RULES[key].abroad ?? false, ...data } });

  // Never log the secrets themselves, only that they changed.
  const changed = [
    enabled ? "on" : "off",
    minOrder !== null && `min ₹${minOrder}`,
    maxOrder !== null && `max ₹${maxOrder}`,
    key === "UPI" && data.upiId && `UPI ID ${data.upiId}`,
    key === "RAZORPAY" && data.abroad && "abroad",
    data.keyId && data.keyId !== current?.keyId && `key id ${data.keyId}`,
    data.keySecretEnc && "new key secret",
    data.webhookSecEnc && "new webhook secret",
  ].filter(Boolean).join(", ");
  await audit("payments.updated", { userId: me.id, detail: `${PAY_LABEL[key]}: ${changed}` });
  revalidate();
  return { ok: [`${PAY_LABEL[key]} saved.`, ...notes].join(" ") };
}

/** "Test connection": tries the saved Razorpay keys. */
export async function testRazorpayConnection(_: AdminFormState): Promise<AdminFormState> {
  const me = await requirePermission("payments");
  const keys = await razorpayKeys();
  if (!keys) return { error: "No Razorpay keys saved yet (or they can't be read: enter them again)." };
  const test = await testRazorpay(keys);
  await audit("payments.tested", { userId: me.id, detail: `Razorpay ${keys.keyId}: ${test ? test.error : "ok"}` });
  if (test) return { error: test.error };
  await prisma.paymentMethod.update({ where: { key: "RAZORPAY" }, data: { checkedAt: new Date() } });
  revalidatePath("/admin/payments");
  return { ok: `Connected to Razorpay (${razorpayMode(keys.keyId)} mode).` };
}

/** Quick on/off from the list. */
export async function togglePaymentMethod(fd: FormData) {
  const me = await requirePermission("payments");
  const key = z.enum(PAY_METHODS).safeParse(fd.get("key"));
  if (!key.success) return;
  const k: PayMethod = key.data;
  const row = await prisma.paymentMethod.findUnique({ where: { key: k } });
  const enabled = !(row ? row.enabled : DEFAULT_RULES[k].enabled);
  if (enabled && k === "RAZORPAY" && !row?.keySecretEnc) return; // the form says why
  if (row) await prisma.paymentMethod.update({ where: { key: k }, data: { enabled } });
  else await prisma.paymentMethod.create({ data: { key: k, enabled } });
  await audit("payments.updated", { userId: me.id, detail: `${PAY_LABEL[k]} switched ${enabled ? "on" : "off"}` });
  revalidate();
}
