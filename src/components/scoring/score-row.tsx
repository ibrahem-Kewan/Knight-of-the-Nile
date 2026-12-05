"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { finalizeResult } from "@/server/actions/scoring";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Check } from "lucide-react";

export function ScoreRow({
  registrationId, athlete, discipline, distance, initialPoints, finalized,
}: {
  registrationId: string; athlete: string; discipline: string;
  /** Shooting distance label (PR-19); one row — and one result — per distance. */
  distance?: string | null;
  initialPoints: number | null; finalized: boolean;
}) {
  const t = useTranslations("scoring");
  const [points, setPoints] = useState(initialPoints != null ? String(initialPoints) : "");
  const [isFinal, setIsFinal] = useState(finalized);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <tr className="border-t border-border">
      <td className="p-3 font-medium">{athlete}</td>
      <td className="p-3 text-muted-foreground">{discipline}</td>
      <td className="p-3 whitespace-nowrap">{distance ?? "—"}</td>
      <td className="p-3">
        <Input
          type="number"
          value={points}
          onChange={(e) => setPoints(e.target.value)}
          className="h-9 w-28"
          disabled={pending}
          aria-invalid={error ? true : undefined}
        />
        {error && (
          <p role="alert" className="mt-1 max-w-xs break-words text-xs text-danger">
            {t.has(error) ? t(error) : t("errGeneric")}
          </p>
        )}
      </td>
      <td className="p-3">
        {isFinal ? (
          <Badge variant="success"><Check className="me-1 h-3 w-3" /> {t("finalized")}</Badge>
        ) : (
          <Button
            size="sm"
            disabled={pending || points === ""}
            onClick={() =>
              start(async () => {
                setError(null);
                const res = await finalizeResult(registrationId, Number(points));
                if (res?.ok) setIsFinal(true);
                else setError(res?.error ?? "errGeneric");
              })
            }
          >
            {t("finalize")}
          </Button>
        )}
      </td>
    </tr>
  );
}
