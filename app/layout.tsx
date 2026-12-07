import type { Metadata, Viewport } from "next";
import { Fraunces, Geist_Mono, Manrope, Noto_Sans_Devanagari, Noto_Sans_Gujarati, Noto_Serif_Devanagari, Noto_Serif_Gujarati } from "next/font/google";
import { headers } from "next/headers";
import { getLanguages, getPrefs, getT } from "@/lib/prefs";
import "lenis/dist/lenis.css";
import "./globals.css";

// Display: Fraunces, a soft, warm "old style" serif with a characterful italic (variable: weight, optical size, softness).
// Text: Manrope, a modern, friendly grotesk that stays clear at small sizes. Codes and order numbers: Geist Mono.
const serif = Fraunces({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz", "SOFT"],
  variable: "--font-serif",
  display: "swap",
});
const sans = Manrope({ subsets: ["latin"], variable: "--font-body", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

// Hindi and Gujarati. Not preloaded: the browser only fetches them when those scripts appear on the page.
const deva = Noto_Sans_Devanagari({ subsets: ["devanagari"], weight: ["400", "500"], variable: "--font-deva", display: "swap", preload: false });
const guj = Noto_Sans_Gujarati({ subsets: ["gujarati"], weight: ["400", "500"], variable: "--font-guj", display: "swap", preload: false });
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
    <html lang={lang} dir={info?.dir ?? "ltr"} data-script={info?.latin === false ? "joined" : "latin"} className={`${serif.variable} ${sans.variable} ${mono.variable} ${deva.variable} ${guj.variable} ${devaSerif.variable} ${gujSerif.variable}`}>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
