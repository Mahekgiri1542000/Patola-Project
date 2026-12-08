import type { Metadata } from "next";
import { getT } from "@/lib/prefs";
import { WishlistView } from "./WishlistView";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("wish.title"), robots: { index: false } };
}

export default async function WishlistPage() {
  const t = await getT();
  return (
    <div className="mx-auto max-w-[1400px] px-5 py-16 md:px-8 md:py-20">
      <div className="mb-12 text-center">
        <h1 className="section-title">{t("wish.title")}</h1>
        <p className="mt-4 text-muted">{t("wish.sub")}</p>
      </div>
      <WishlistView />
    </div>
  );
}
