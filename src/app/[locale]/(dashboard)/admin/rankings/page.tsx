import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { RankingsView } from "@/components/rankings/rankings-view";

export default async function AdminRankingsPage({
  searchParams,
}: {
  searchParams: Promise<{ distance?: string }>;
}) {
  await requireRole(["super_admin", "admin"]);
  const { distance } = await searchParams;
  const t = await getTranslations("pages.adminRankings");

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl text-gold">{t("title")}</h1>
      <RankingsView distanceParam={distance} basePath="/admin/rankings" showScope emptyText={t("empty")} limit={200} />
    </div>
  );
}
