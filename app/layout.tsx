import type { Metadata, Viewport } from "next";
import { Fraunces, Hind, Hind_Vadodara, Noto_Serif_Devanagari, Noto_Serif_Gujarati } from "next/font/google";
import { headers } from "next/headers";
import { getLanguages, getPrefs, getT } from "@/lib/prefs";
import "lenis/dist/lenis.css";
import "./globals.css";

// Display: Fraunces at full softness, a warm "old style" serif with a characterful italic (variable: weight, optical size, softness).
// Text: Hind Vadodara, a clear humanist sans drawn in Ahmedabad with Latin and Gujarati in one family,
// so English and Gujarati body text match. Hindi uses Hind, its Devanagari sister.
// Headings in Hindi and Gujarati use Noto Serif Devanagari / Gujarati, next to Fraunces.
const serif = Fraunces({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz", "SOFT"],
  variable: "--font-serif",
  display: "swap",
});
const sans = Hind_Vadodara({ subsets: ["latin", "gujarati"], weight: ["400", "500", "600", "700"], variable: "--font-body", display: "swap" });

// Not preloaded: the browser only fetches them when those scripts appear on the page.
const deva = Hind({ subsets: ["devanagari"], weight: ["400", "500", "600"], variable: "--font-deva", display: "swap", preload: false });
const devaSerif = Noto_Serif_Devanagari({ subsets: ["devanagari"], weight: "400", variable: "--font-deva-serif", display: "swap", preload: false });
const gujSerif = Noto_Serif_Gujarati({ subsets: ["gujarati"], weight: "400", variable: "--font-guj-serif", display: "swap", preload: false });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: { default: t("meta.title"), template: "%s | GUJ Patolas" }, description: t("meta.desc") };
}

export const viewport: Viewport = { themeColor: "#17120f" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Reading headers makes every page render per-request, so Next.js can attach
  // the CSP nonce (set in middleware.ts) to its scripts.
  await headers();
  const { lang } = await getPrefs();
  const info = (await getLanguages()).find((l) => l.code === lang);
  return (
    <html lang={lang} dir={info?.dir ?? "ltr"} data-script={info?.latin === false ? "joined" : "latin"} className={`${serif.variable} ${sans.variable} ${deva.variable} ${devaSerif.variable} ${gujSerif.variable}`}>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
