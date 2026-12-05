"use client";

import { useTranslations } from "next-intl";
import { SHOOTING_DISTANCES } from "@/lib/tournaments/distances";

/**
 * Multi-select of shooting distances (مدى الرمي) as toggle chips. Plain checkboxes named
 * `shooting_distances`, so the surrounding <form> submits them with FormData (getAll).
 */
export function DistancePicker({ idPrefix, defaultValue = [] }: { idPrefix: string; defaultValue?: number[] }) {
  const t = useTranslations("tadmin");
  const selected = new Set(defaultValue);
  return (
    <fieldset className="space-y-2 sm:col-span-2">
      <legend className="text-sm font-medium">{t("distances")}</legend>
      <div className="flex flex-wrap gap-2">
        {SHOOTING_DISTANCES.map((m) => {
          const id = `${idPrefix}-dist-${m}`;
          return (
            <label key={m} htmlFor={id} className="cursor-pointer">
              <input
                id={id}
                type="checkbox"
                name="shooting_distances"
                value={m}
                defaultChecked={selected.has(m)}
                className="peer sr-only"
              />
              <span className="inline-flex h-10 min-w-[4.25rem] items-center justify-center rounded-md border border-border bg-background px-3 text-sm transition-colors peer-checked:border-gold peer-checked:bg-gold/15 peer-checked:font-semibold peer-checked:text-gold-deep peer-focus-visible:ring-2 peer-focus-visible:ring-gold dark:peer-checked:text-gold">
                {t("distanceM", { n: m })}
              </span>
            </label>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">{t("distancesHint")}</p>
    </fieldset>
  );
}
