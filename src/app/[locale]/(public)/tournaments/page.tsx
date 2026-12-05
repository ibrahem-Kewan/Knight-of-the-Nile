import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { withoutPendingDeletion } from "@/lib/content/state";
import { Link } from "@/lib/i18n/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Trophy } from "lucide-react";
import { distancesOf } from "@/lib/tournaments/distances";

const statusKey: Record<string, string> = {
  registration_open: "stRegOpen",
  registration_closed: "stRegClosed",
  ongoing: "stOngoing",
  completed: "stCompleted",
  published: "stPublished",
  cancelled: "stCancelled",
};

export default async function TournamentsPage() {
  const locale = await getLocale();
  const t = await getTranslations("nav");
  const tt = await getTranslations("tadmin");
  const supabase = await createClient();

  const { data: tournamentsRows, error: tournamentsError } = await supabase
    .from("tournaments")
    .select("*")
    .neq("status", "draft")
    .is("deleted_at", null)
    .order("start_date", { ascending: false })
    .limit(50);
  if (tournamentsError) console.error("[tournaments]", tournamentsError.message);
  const tournaments = withoutPendingDeletion(tournamentsRows);

  return (
    <div className="container px-4 sm:px-6 lg:px-10 xl:px-14 py-8 sm:py-10 lg:py-12">
      <h1 className="mb-6 font-display text-3xl text-gold">{t("tournaments")}</h1>
      {!tournaments?.length ? (
        <p className="text-muted-foreground">{tt("noTournaments")}</p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {tournaments.map((t) => (
            <Link key={t.id} href={`/tournaments/${t.slug}`}>
              <Card className="h-full transition-colors hover:border-gold">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <Trophy className="h-5 w-5 text-nile" />
                    <Badge variant="secondary">{tt(statusKey[t.status] ?? t.status as never)}</Badge>
                  </div>
                  <CardTitle>{locale === "ar" ? t.title_ar : t.title_en ?? t.title_ar}</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground">
                  {t.venue && <p>{t.venue}</p>}
                  {t.start_date && (
                    <p>{new Date(t.start_date).toLocaleDateString(locale)}</p>
                  )}
                  {distancesOf(t.shooting_distances).length > 0 && (
                    <p>{distancesOf(t.shooting_distances).map((m) => tt("distanceM", { n: m })).join(locale === "ar" ? "، " : ", ")}</p>
                  )}
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
