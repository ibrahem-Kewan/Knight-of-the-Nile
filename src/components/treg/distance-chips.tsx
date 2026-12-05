"use client";

import { useTranslations } from "next-intl";
import { Check } from "lucide-react";

/**
 * Controlled multi-select of a tournament's shooting distances (PR-19). Distances the athlete is
 * already registered for are shown checked and locked.
 */
export function DistanceChips({
  options,
  value,
  onChange,
  registered = [],
  legend,
  hint,
  disabled,
}: {
  options: number[];
  value: number[];
  onChange: (next: number[]) => void;
  registered?: number[];
  legend: string;
  hint?: string;
  disabled?: boolean;
}) {
  const t = useTranslations("tadmin");
  const tr = useTranslations("treg");
  const toggle = (m: number) =>
    onChange(value.includes(m) ? value.filter((v) => v !== m) : [...value, m].sort((a, b) => a - b));

  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="text-sm text-muted-foreground">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((m) => {
          const done = registered.includes(m);
          const on = done || value.includes(m);
          return (
            <button
              key={m}
              type="button"
              aria-pressed={on}
              disabled={done || disabled}
              onClick={() => toggle(m)}
              title={done ? tr("registeredTag") : undefined}
              className={`inline-flex h-10 min-w-[4.5rem] items-center justify-center gap-1 rounded-md border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold disabled:cursor-not-allowed ${
                on
                  ? "border-gold bg-gold/15 font-semibold text-gold-deep dark:text-gold"
                  : "border-border bg-background hover:border-gold/60"
              } ${done ? "opacity-70" : ""}`}
            >
              {on && <Check className="h-3.5 w-3.5" aria-hidden />}
              {t("distanceM", { n: m })}
              {done && <span className="sr-only"> — {tr("registeredTag")}</span>}
            </button>
          );
        })}
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </fieldset>
  );
}
