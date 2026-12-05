import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { enumLabel } from "@/lib/i18n/labels";
import { Link } from "@/lib/i18n/navigation";

type Row = {
  position: number | null;
  total_points: number | string;
  scope: string;
  distance_m?: number | null;
  profiles: { display_name: string | null; first_name_ar: string | null; last_name_ar: string | null } | null;
  sports: { name_ar: string; name_en: string } | null;
  disciplines: { name_ar: string; name_en: string } | null;
};

/**
 * Rankings table with a shooting-distance filter (PR-19): "overall" (all points, as before) by default,
 * or one distance. Shared by /rankings and /admin/rankings. `*` + JS filtering so it keeps working
 * before migration 0051 adds rankings.distance_m.
 */
export async function RankingsView({
  distanceParam,
  basePath,
  showScope = false,
  emptyText,
  limit = 100,
}: {
  distanceParam?: string;
  basePath: string;
  showScope?: boolean;
  emptyText: string;
  limit?: number;
}) {
  const locale = await getLocale();
  const ar = locale === "ar";
  const tt = await getTranslations("table");
  const te = await getTranslations("enums");
  const tr = await getTranslations("pages.publicRankings");
  const td = await getTranslations("tadmin");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("rankings")
    .select("*, profiles(display_name, first_name_ar, last_name_ar), sports(name_ar, name_en), disciplines(name_ar, name_en)")
    .order("position", { ascending: true })
    .limit(2000);
  if (error) console.error("[rankings]", error.code, error.message);
  const all = (data ?? []) as unknown as Row[];

  const distances = [...new Set(all.map((r) => r.distance_m).filter((m): m is number => m != null))].sort((a, b) => a - b);
  const wanted = Number(distanceParam);
  const selected = Number.isInteger(wanted) && distances.includes(wanted) ? wanted : null;

  const name = (x: { name_ar: string; name_en: string } | null) => (x ? (ar ? x.name_ar : x.name_en) : "");
  const rows = all
    .filter((r) => (r.distance_m ?? null) === selected)
    .sort(
      (a, b) =>
        name(a.sports).localeCompare(name(b.sports), locale) ||
        name(a.disciplines).localeCompare(name(b.disciplines), locale) ||
        (a.position ?? 0) - (b.position ?? 0),
    )
    .slice(0, limit);

  const chip = (active: boolean) =>
    `inline-flex h-9 items-center rounded-full border px-3 text-sm transition-colors ${
      active ? "border-gold bg-gold/15 font-semibold text-gold-deep dark:text-gold" : "border-border hover:border-gold/60"
    }`;

  return (
    <div className="space-y-4">
      {distances.length > 0 && (
        <nav aria-label={tr("filterLabel")} className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">{tr("filterLabel")}:</span>
          <Link href={basePath} className={chip(selected === null)} aria-current={selected === null ? "page" : undefined}>
            {tr("overall")}
          </Link>
          {distances.map((m) => (
            <Link
              key={m}
              href={`${basePath}?distance=${m}`}
              className={chip(selected === m)}
              aria-current={selected === m ? "page" : undefined}
            >
              {td("distanceM", { n: m })}
            </Link>
          ))}
        </nav>
      )}

      {!rows.length ? (
        <p className="text-muted-foreground">{emptyText}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="p-3 text-start">#</th>
                <th className="p-3 text-start">{tt("athlete")}</th>
                <th className="p-3 text-start">{tt("sport")}</th>
                <th className="p-3 text-start">{tt("discipline")}</th>
                {showScope && <th className="p-3 text-start">{tt("scope")}</th>}
                <th className="p-3 text-start">{tt("points")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-border">
                  <td className="p-3 font-display text-gold">{r.position}</td>
                  <td className="p-3">
                    {r.profiles?.display_name ?? `${r.profiles?.first_name_ar ?? ""} ${r.profiles?.last_name_ar ?? ""}`}
                  </td>
                  <td className="p-3 text-muted-foreground">{name(r.sports)}</td>
                  <td className="p-3 text-muted-foreground">{name(r.disciplines) || "—"}</td>
                  {showScope && <td className="p-3 text-muted-foreground">{enumLabel(te, "scope", r.scope)}</td>}
                  <td className="p-3 font-medium">{Number(r.total_points)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
