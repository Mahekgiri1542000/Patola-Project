import Link from "next/link";
import { getT } from "@/lib/prefs";

export default async function NotFound() {
  const t = await getT();
  return (
    <div className="relative grid min-h-[100svh] place-items-center overflow-hidden bg-ink px-5 text-center text-ivory">
      <p className="pointer-events-none absolute inset-0 grid place-items-center font-display text-[40vw] leading-none text-ivory/[0.04] select-none" aria-hidden>
        404
      </p>
      <div className="relative">
        <p className="eyebrow text-ivory/50">{t("product.nfEyebrow")}</p>
        <h1 className="mt-6 text-[clamp(3rem,8vw,7rem)] leading-[0.9]">
          {t("product.nfT1")} <span className="italic text-marigold">{t("product.nfT2")}</span>
        </h1>
        <p className="mt-6 text-ivory/60">{t("product.nfBody")}</p>
        <Link href="/" className="btn btn-light mt-10">{t("product.nfBack")}</Link>
      </div>
    </div>
  );
}
