"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { errorLabel, money } from "@/lib/i18n/labels";
import { amountDue } from "@/lib/tournaments/distances";
import { registerToTournament } from "@/server/actions/registration";
import { Button } from "@/components/ui/button";
import { DistanceChips } from "@/components/treg/distance-chips";
import { CheckCircle2 } from "lucide-react";

type Discipline = { id: string; name_ar: string; name_en: string };

/**
 * Athlete self-registration: one category + (PR-19) one or more of the tournament's shooting distances.
 * `registered` = distances this athlete already holds per category, shown locked. The total shown is
 * for display; the amount due is computed by the DB at checkout.
 */
export function RegisterControl({
  tournamentId,
  disciplines,
  distances = [],
  registered = {},
  locked = {},
  fees = 0,
  extraFee = 0,
  currency = "EGP",
}: {
  tournamentId: string;
  disciplines: Discipline[];
  distances?: number[];
  registered?: Record<string, number[]>;
  /** Every distance already used per category (incl. rejected/withdrawn) — not selectable again. */
  locked?: Record<string, number[]>;
  fees?: number;
  extraFee?: number;
  currency?: string;
}) {
  const t = useTranslations("treg");
  const tErr = useTranslations("errors");
  const te = useTranslations("enums");
  const locale = useLocale();
  const router = useRouter();
  const [disc, setDisc] = useState(disciplines[0]?.id ?? "");
  const [picked, setPicked] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const hasDistances = distances.length > 0;
  const already = locked[disc] ?? registered[disc] ?? [];
  // Same count as the DB (tournament_fee_breakdown): every distance entry, across categories.
  const existingEntries = Object.values(registered).reduce((n, list) => n + list.length, 0);
  const totalCount = existingEntries + picked.length;
  const total = amountDue(fees, extraFee, totalCount);
  const canSubmit = !!disc && (!hasDistances || picked.length > 0);

  if (done) {
    return (
      <p role="status" className="flex items-center gap-2 rounded-md border border-success/40 bg-success/10 p-4 text-success">
        <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden /> {t("success")}
      </p>
    );
  }

  return (
    <div className="space-y-4 rounded-lg border border-border bg-card p-5">
      <h3 className="font-semibold">{t("register")}</h3>
      <div className="space-y-1.5">
        <label htmlFor={`${tournamentId}-disc`} className="text-sm text-muted-foreground">{t("chooseDiscipline")}</label>
        <select
          id={`${tournamentId}-disc`}
          value={disc}
          onChange={(e) => { setDisc(e.target.value); setPicked([]); }}
          className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
        >
          {disciplines.map((d) => (
            <option key={d.id} value={d.id}>{locale === "ar" ? d.name_ar : d.name_en}</option>
          ))}
        </select>
      </div>

      {hasDistances && (
        <DistanceChips
          options={distances}
          value={picked}
          onChange={setPicked}
          registered={already}
          legend={t("distances")}
          hint={t("distancesHint")}
          disabled={pending}
        />
      )}

      {hasDistances && fees + extraFee > 0 && picked.length > 0 && (
        <p className="text-sm">
          <span className="text-muted-foreground">{t("total")}: </span>
          <span className="font-semibold text-gold-deep dark:text-gold">{money(te, total, currency)}</span>
          {extraFee > 0 && totalCount > 1 && (
            <span className="block text-xs text-muted-foreground">
              {t("feeBreakdown", { base: money(te, fees, currency), extra: money(te, extraFee, currency), n: totalCount - 1 })}
            </span>
          )}
        </p>
      )}

      <Button
        disabled={pending || !canSubmit}
        onClick={() =>
          start(async () => {
            setErr(null);
            const res = await registerToTournament(tournamentId, disc, picked);
            if (res?.ok) {
              setDone(true);
              router.refresh();
            } else if (res?.error === "already") setErr(t("already"));
            else if (res?.error === "closed") setErr(t("closed"));
            else setErr(errorLabel(tErr, res?.error));
          })
        }
      >
        {t("submit")}
      </Button>
      {hasDistances && !picked.length && <p className="text-xs text-muted-foreground">{t("pickDistance")}</p>}
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
    </div>
  );
}
