"use client";

import { useMemo, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { coachRegisterAthlete } from "@/server/actions/coach";
import { Button } from "@/components/ui/button";
import { DistanceChips } from "@/components/treg/distance-chips";
import { distancesOf } from "@/lib/tournaments/distances";
import { CheckCircle2 } from "lucide-react";

type Athlete = { id: string; name: string };
type Tournament = { id: string; title_ar: string; title_en: string | null; sport_id: string; shooting_distances?: unknown };
type Discipline = { id: string; sport_id: string; name_ar: string; name_en: string };

export function CoachRegisterForm({
  athletes, tournaments, disciplines,
}: { athletes: Athlete[]; tournaments: Tournament[]; disciplines: Discipline[] }) {
  const locale = useLocale();
  const ar = locale === "ar";
  const t = useTranslations("pages.coachRegister");
  const tErr = useTranslations("errors");
  const [athlete, setAthlete] = useState(athletes[0]?.id ?? "");
  const [tournament, setTournament] = useState(tournaments[0]?.id ?? "");
  const sportId = tournaments.find((tour) => tour.id === tournament)?.sport_id;
  const discList = useMemo(() => disciplines.filter((d) => d.sport_id === sportId), [disciplines, sportId]);
  const [disc, setDisc] = useState(discList[0]?.id ?? "");
  // PR-19: one or more of the tournament's shooting distances (one registration per distance).
  const offered = useMemo(
    () => distancesOf(tournaments.find((tour) => tour.id === tournament)?.shooting_distances),
    [tournaments, tournament],
  );
  const [picked, setPicked] = useState<number[]>([]);
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  if (!athletes.length) return <p className="text-muted-foreground">{t("noAthletes")}</p>;
  if (!tournaments.length) return <p className="text-muted-foreground">{t("noTournaments")}</p>;

  const sel = "h-10 w-full rounded-md border border-border bg-background px-3 text-sm";

  return (
    <div className="max-w-lg space-y-4 rounded-lg border border-border bg-card p-6">
      <div className="space-y-1.5">
        <label className="text-sm text-muted-foreground">{t("athlete")}</label>
        <select className={sel} value={athlete} onChange={(e) => setAthlete(e.target.value)}>
          {athletes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </div>
      <div className="space-y-1.5">
        <label className="text-sm text-muted-foreground">{t("tournament")}</label>
        <select className={sel} value={tournament} onChange={(e) => {
          const next = e.target.value;
          const nextSport = tournaments.find((tour) => tour.id === next)?.sport_id;
          setTournament(next);
          setDisc(disciplines.find((d) => d.sport_id === nextSport)?.id ?? "");
          setPicked([]);
          setMsg(null);
        }}>
          {tournaments.map((tour) => <option key={tour.id} value={tour.id}>{ar ? tour.title_ar : tour.title_en ?? tour.title_ar}</option>)}
        </select>
      </div>
      <div className="space-y-1.5">
        <label className="text-sm text-muted-foreground">{t("discipline")}</label>
        <select className={sel} value={disc} onChange={(e) => setDisc(e.target.value)}>
          {discList.map((d) => <option key={d.id} value={d.id}>{ar ? d.name_ar : d.name_en}</option>)}
        </select>
      </div>
      {offered.length > 0 && (
        <DistanceChips
          options={offered}
          value={picked}
          onChange={setPicked}
          legend={t("distances")}
          hint={t("distancesHint")}
          disabled={pending}
        />
      )}
      {msg && (
        <p className={`flex items-center gap-2 text-sm ${msg.ok ? "text-success" : "text-danger"}`}>
          {msg.ok && <CheckCircle2 className="h-4 w-4" />}{msg.text}
        </p>
      )}
      <Button
        disabled={pending || !athlete || !tournament || !disc || (offered.length > 0 && !picked.length)}
        onClick={() =>
          start(async () => {
            const res = await coachRegisterAthlete(athlete, tournament, disc || discList[0]?.id, picked);
            if (res?.ok) { setMsg({ ok: true, text: t("success") }); setPicked([]); }
            else if (res?.error === "already") setMsg({ text: t("already") });
            else setMsg({ text: tErr.has(res?.error ?? "") ? tErr(res?.error as never) : t("failed") });
          })
        }
      >
        {t("submit")}
      </Button>
    </div>
  );
}
