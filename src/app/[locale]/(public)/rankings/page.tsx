import { getTranslations } from "next-intl/server";
import { RankingsView } from "@/components/rankings/rankings-view";

export default async function RankingsPage({
  searchParams,
}: {
  searchParams: Promise<{ distance?: string }>;
}) {
  const { distance } = await searchParams;
  const t = await getTranslations("nav");
  const tp = await getTranslations("pages.publicRankings");

  return (
    <div className="container px-4 sm:px-6 lg:px-10 xl:px-14 py-8 sm:py-10 lg:py-12">
      <h1 className="mb-6 font-display text-3xl text-gold">{t("rankings")}</h1>
      <RankingsView distanceParam={distance} basePath="/rankings" emptyText={tp("empty")} />
    </div>
  );
}
