import "server-only";

/*
  The shop's public contact details, from .env (blank = that link is not shown):
    STORE_PHONE="+91 98xxx xxxxx"      shown in the footer, tap to call
    STORE_WHATSAPP="9198xxxxxxxx"      country code + number, digits only; footer link and the chat button
    STORE_INSTAGRAM="gujpatolas"       handle without @
    STORE_EMAIL="hello@yourdomain.in"
    STORE_ADDRESS="12 Patolawala Street, Patan, Gujarat 384265"   shown in the footer, opens in Maps
*/
export function storeContact() {
  const digits = (v?: string) => (v ?? "").replace(/\D/g, "");
  const phone = (process.env.STORE_PHONE ?? "").trim();
  const wa = digits(process.env.STORE_WHATSAPP);
  const insta = (process.env.STORE_INSTAGRAM ?? "").trim().replace(/^@/, "").replace(/[^\w.]/g, "");
  const email = (process.env.STORE_EMAIL ?? "").trim();
  const address = (process.env.STORE_ADDRESS ?? "").trim().slice(0, 200);
  return {
    phone: phone ? { label: phone, href: `tel:${phone.replace(/[^\d+]/g, "")}` } : null,
    whatsapp: wa.length >= 10 ? `https://wa.me/${wa}` : null,
    instagram: insta ? { label: `@${insta}`, href: `https://instagram.com/${insta}` } : null,
    email: email.includes("@") ? { label: email, href: `mailto:${email}` } : null,
    address: address ? { label: address, href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` } : null,
  };
}
