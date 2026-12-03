import { getT } from "@/lib/prefs";
import { TrackOrder } from "./TrackOrder";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("track.metaTitle"), description: t("track.metaDesc") };
}

export default async function TrackPage() {
  const t = await getT();
  return (
    <div className="mx-auto max-w-[1200px] px-5 pb-20 pt-12 md:px-10">
      <p className="eyebrow mb-5" data-reveal>{t("track.eyebrow")}</p>
      <h1 key={t("track.h1a")} className="mb-14 text-[clamp(3rem,7vw,6rem)] leading-[0.9]" data-split="load">
        {t("track.h1a")} <span className="italic text-maroon">{t("track.h1b")}</span>
      </h1>
      <TrackOrder />
    </div>
  );
}
