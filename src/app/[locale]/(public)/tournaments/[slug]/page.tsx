import { getLocale, getTranslations } from "next-intl/server";
import { enumLabel, money } from "@/lib/i18n/labels";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { decodeSlug } from "@/lib/content/slug";
import { getProfile } from "@/lib/auth/session";
import { localized } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/lib/i18n/navigation";
import { RegisterControl } from "@/components/treg/register-control";
import { distancesOf } from "@/lib/tournaments/distances";
import { tournamentDue } from "@/lib/payments/tournament-due";

export default async function TournamentDetail({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const slug = decodeSlug((await params).slug);
  const locale = await getLocale();
  const tr = await getTranslations("treg");
  const ck = await getTranslations("checkout");
  const tp = await getTranslations("pages.tournament");
  const tt = await getTranslations("tadmin");
  const te = await getTranslations("enums");
  const supabase = await createClient();

  const { data: t, error: loadError } = await supabase
    .from("tournaments")
    .select("*, sports(name_ar,name_en)")
    .eq("slug", slug)
    .maybeSingle();
  if (loadError) console.error("[tournament-detail]", loadError.message);

  if (!t || t.status === "draft" || t.deleted_at || t.deletion_requested_at) notFound();

  const title = locale === "ar" ? t.title_ar : t.title_en ?? t.title_ar;
  const isOpen = t.status === "registration_open";
  const distances = distancesOf(t.shooting_distances);

  const me = await getProfile();
  let disciplines: { id: string; name_ar: string; name_en: string }[] = [];
  if (isOpen && me?.role === "athlete" && me.status === "active") {
    const { data } = await supabase
      .from("disciplines")
      .select("id, name_ar, name_en")
      .eq("sport_id", t.sport_id)
      .eq("is_active", true);
    disciplines = (data ?? []) as typeof disciplines;
  }

  // PR-19: the athlete's current distance entries per category (locked chips in the form).
  // `*` so the page keeps working before migration 0051 adds distance_m.
  const registered: Record<string, number[]> = {};
  // Rejected / withdrawn entries keep their slot (unique key) → shown locked, not counted in fees.
  const locked: Record<string, number[]> = {};
  if (me?.role === "athlete" && distances.length) {
    const { data: regRows, error: regErr } = await supabase
      .from("tournament_registrations")
      .select("*")
      .eq("tournament_id", t.id)
      .eq("athlete_id", me.id);
    if (regErr) console.error("[tournament-detail] registrations", regErr.message);
    for (const r of (regRows ?? []) as { discipline_id: string; distance_m?: number | null; status: string }[]) {
      if (r.distance_m == null) continue;
      (locked[r.discipline_id] ??= []).push(Number(r.distance_m));
      if (r.status === "rejected" || r.status === "withdrawn") continue;
      (registered[r.discipline_id] ??= []).push(Number(r.distance_m));
    }
  }
  const extraFee = Number(t.distance_extra_fee ?? 0) || 0;
  // Pay link only when this user still owes something (amount computed by the DB, PR-19).
  const due = me && (Number(t.fees) > 0 || extraFee > 0) ? await tournamentDue(supabase, t.id) : null;

  return (
    <div className="container max-w-3xl px-4 sm:px-6 lg:px-10 xl:px-14 py-8 sm:py-10 lg:py-12">
      <div className="mb-4 flex items-center gap-3">
        <Badge variant="secondary">{enumLabel(te, "scope", t.scope)}</Badge>
        <span className="text-sm text-muted-foreground">{t.venue}</span>
      </div>
      <h1 className="mb-2 font-display text-3xl text-gold">{title}</h1>
      <p className="mb-6 whitespace-pre-line text-muted-foreground">
        {localized(t.description as never, locale)}
      </p>
      <dl className="mb-8 grid grid-cols-2 gap-4 rounded-lg border border-border bg-card p-5 text-sm">
        <div>
          <dt className="text-muted-foreground">{tp("startDate")}</dt>
          <dd>{t.start_date ? new Date(t.start_date).toLocaleDateString(locale) : "—"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{tp("endDate")}</dt>
          <dd>{t.end_date ? new Date(t.end_date).toLocaleDateString(locale) : "—"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{tp("max")}</dt>
          <dd>{t.max_participants ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{tp("fees")}</dt>
          <dd>{Number(t.fees) > 0 ? money(te, t.fees, t.currency) : tp("free")}</dd>
        </div>
        {distances.length > 1 && extraFee > 0 && (
          <div>
            <dt className="text-muted-foreground">{tp("extraFee")}</dt>
            <dd>{money(te, extraFee, t.currency)}</dd>
          </div>
        )}
        {distances.length > 0 && (
          <div className="col-span-2">
            <dt className="text-muted-foreground">{tp("distances")}</dt>
            <dd className="mt-1 flex flex-wrap gap-1.5">
              {distances.map((m) => (
                <Badge key={m} variant="secondary">{tt("distanceM", { n: m })}</Badge>
              ))}
            </dd>
          </div>
        )}
      </dl>

      {isOpen && me?.role === "athlete" && me.status === "active" && disciplines.length > 0 && (
        <RegisterControl
          tournamentId={t.id}
          disciplines={disciplines}
          distances={distances}
          registered={registered}
          locked={locked}
          fees={Number(t.fees) || 0}
          extraFee={extraFee}
          currency={t.currency}
        />
      )}
      {me && due && due.due > 0 && (
        <div className="mt-4">
          <Button asChild size="lg" variant="outline">
            {/* The amount is computed on the server at checkout (PR-19), not passed in the link. */}
            <Link href={`/checkout?context=tournament&id=${t.id}&title=${encodeURIComponent(title)}`}>
              {ck("pay")}
            </Link>
          </Button>
        </div>
      )}
      {isOpen && !me && (
        <Button asChild size="lg">
          <Link href="/login">{tr("loginToRegister")}</Link>
        </Button>
      )}
    </div>
  );
}
