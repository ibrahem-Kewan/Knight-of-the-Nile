"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { previewMemberStartDate, setMemberStartDate, type StartPreview } from "@/server/actions/training";
import { isYmd, startBounds } from "@/lib/training/dates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * The single place where a membership's start day is shown AND changed: an always-visible date field.
 * Picking a different day reveals a mandatory reason + a read-only preview of the effect on used/remaining sessions
 * and unpaid sessions; saving recalculates everything (billing_calc reads start_date) and refreshes the page.
 */
export function StartDateEditor({
  membershipId,
  current,
  today,
  groupStartsOn,
  ariaLabel,
}: {
  membershipId: string;
  current: string;
  today: string;
  groupStartsOn?: string | null;
  ariaLabel?: string;
}) {
  const t = useTranslations("training");
  const uid = useId();
  const [pending, start] = useTransition();
  const [loading, startLoading] = useTransition();
  const router = useRouter();
  const [date, setDate] = useState(current);
  const [preview, setPreview] = useState<StartPreview | null>(null);
  const [previewErr, setPreviewErr] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const latest = useRef(date);
  latest.current = date;
  const changed = date !== current && isYmd(date);

  // Follow the server value after a refresh (saved here, or changed elsewhere).
  useEffect(() => {
    setDate(current);
  }, [current]);

  useEffect(() => {
    setPreview(null);
    setPreviewErr(null);
    if (date === current || !isYmd(date)) return;
    const asked = date;
    const timer = setTimeout(() => {
      startLoading(async () => {
        const res = await previewMemberStartDate(membershipId, asked);
        if (latest.current !== asked) return;
        if (res?.ok && res.preview) setPreview(res.preview);
        else setPreviewErr(res?.error ?? "errGeneric");
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [date, current, membershipId]);

  const { min, max } = startBounds(today, groupStartsOn ?? null, current);
  const msg = (code: string) => (t.has(code) ? t(code) : t("errGeneric"));
  const blocked = !!preview?.errorCode || !!previewErr;
  const waiting = changed && !preview && !previewErr;

  return (
    <form
      className="min-w-0 basis-full space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!changed) return;
        const reason = String(new FormData(e.currentTarget).get("reason") ?? "");
        start(async () => {
          setErr(null);
          const res = await setMemberStartDate(membershipId, date, reason);
          if (res?.ok) {
            setSaved(true);
            router.refresh();
          } else setErr(res?.error ?? "errGeneric");
        });
      }}
    >
      <div className="min-w-0 space-y-1">
        <Label htmlFor={`${uid}-d`} className="block text-xs text-muted-foreground">{t("startDate")}</Label>
        <Input
          id={`${uid}-d`}
          type="date"
          dir="ltr"
          required
          value={date}
          min={min}
          max={max}
          aria-label={ariaLabel}
          disabled={pending}
          className="h-11 w-full min-w-0 max-w-full"
          onChange={(e) => {
            setSaved(false);
            setErr(null);
            setDate(e.target.value);
          }}
        />
      </div>
      {saved && !changed && <p role="status" className="text-sm text-success">{t("startSaved")}</p>}
      {changed && (
        <div className="grid min-w-0 gap-2">
          <div className="min-w-0 space-y-1">
            <Label htmlFor={`${uid}-r`} className="block text-xs text-muted-foreground">{t("startReason")}</Label>
            <Input id={`${uid}-r`} name="reason" required minLength={3} maxLength={300} className="h-11" disabled={pending} />
          </div>
          <p aria-live="polite" className="min-w-0 break-words text-sm">
            {loading || waiting ? (
              <span className="text-muted-foreground">{t("previewLoading")}</span>
            ) : previewErr ? (
              <span className="text-danger">{msg(previewErr)}</span>
            ) : preview?.errorCode ? (
              <span className="text-danger">{msg(preview.errorCode)}</span>
            ) : preview ? (
              <span className="text-muted-foreground">
                {t("previewConsumed", { before: preview.consumedBefore, after: preview.consumedAfter })} ·{" "}
                {t("previewRemaining", { before: preview.remainingBefore, after: preview.remainingAfter })}
                {preview.unpaidAfter > 0 && <> · {t("previewOwes", { count: preview.unpaidAfter })}</>}
                {preview.backfillSessions > 0 && (
                  <span className="mt-1 block text-warning">
                    {t("previewBackfill", { count: preview.backfillSessions })}
                    {preview.backfillOthers > 0 && <> {t("previewBackfillOthers", { count: preview.backfillOthers })}</>}
                  </span>
                )}
              </span>
            ) : null}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" size="sm" className="min-h-11" disabled={pending || loading || waiting || blocked}>
              {t("save")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11"
              disabled={pending}
              onClick={() => {
                setErr(null);
                setDate(current);
              }}
            >
              {t("cancel")}
            </Button>
          </div>
        </div>
      )}
      {err && <p role="alert" className="min-w-0 break-words text-sm text-danger">{msg(err)}</p>}
    </form>
  );
}
