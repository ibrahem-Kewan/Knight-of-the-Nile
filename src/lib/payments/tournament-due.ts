import "server-only";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type TournamentDue = {
  base: number;
  extraPerDistance: number;
  distances: number;
  total: number;
  /** This payer's pending + paid payments for the tournament. */
  declared: number;
  /** total − declared (never below 0): what checkout asks for now. */
  due: number;
  currency: string;
};

/**
 * The signed-in user's amount due for a tournament (PR-19): base fee + extra fee for every registered
 * distance after the first — computed by the DB (`my_tournament_due`, migration 0051), never taken from
 * the browser. Payments already declared (pending/paid) are subtracted, so adding a distance later
 * asks only for its extra fee. Before 0051 is applied it falls back to the tournament's base fee read from the DB.
 * `null` = tournament not found / not readable.
 */
export async function tournamentDue(supabase: Supabase, tournamentId: string): Promise<TournamentDue | null> {
  if (!tournamentId) return null;
  const { data, error } = await supabase.rpc("my_tournament_due", { p_tournament: tournamentId });
  if (!error && data) {
    const d = data as {
      base: number; extra_per_distance: number; distances: number; total: number;
      declared: number; due: number; currency: string;
    };
    const total = Number(d.total) || 0;
    return {
      base: Number(d.base) || 0,
      extraPerDistance: Number(d.extra_per_distance) || 0,
      distances: Number(d.distances) || 0,
      total,
      declared: Number(d.declared) || 0,
      due: d.due == null ? total : Number(d.due) || 0,
      currency: d.currency || "EGP",
    };
  }
  if (error) console.error("[tournament-due]", error.code, error.message);

  const { data: t } = await supabase.from("tournaments").select("*").eq("id", tournamentId).maybeSingle();
  if (!t) return null;
  const row = t as { fees: number | string | null; currency: string | null };
  const base = Number(row.fees ?? 0) || 0;
  return { base, extraPerDistance: 0, distances: 0, total: base, declared: 0, due: base, currency: row.currency || "EGP" };
}
