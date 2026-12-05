import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { distancesOf } from "@/lib/tournaments/distances";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** The tournament row as loaded with `select("*")` (columns of later migrations may be missing). */
export type TournamentRow = {
  id: string;
  shooting_distances?: unknown;
};

export type EntryResult = { ok?: true; added?: number; error?: string };

/**
 * Registers an athlete in a tournament for one category and — when the tournament offers shooting
 * distances (0049) — one registration row per chosen distance (PR-19, migration 0051). Shared by the
 * athlete's own registration and the coach registering his athlete. Callers check eligibility first.
 *
 * App-side checks: the distances are required, belong to the tournament and are not already taken by
 * this athlete in this category (only the missing ones are added). The DB re-checks all of it in
 * trg_treg_guard_distance; max_participants (counted per athlete) is checked here through the
 * tournament_has_room() helper and enforced by the trigger under a lock.
 */
export async function insertTournamentEntries(
  supabase: Supabase,
  input: {
    tournament: TournamentRow;
    athleteId: string;
    disciplineId: string;
    registeredBy: string;
    distances: number[];
  },
): Promise<EntryResult> {
  const offered = distancesOf(input.tournament.shooting_distances);
  const requested = [...new Set(input.distances.map(Number))].sort((a, b) => a - b);

  let wanted: (number | null)[];
  if (offered.length) {
    if (!requested.length) return { error: "errDistanceRequired" };
    if (requested.some((d) => !Number.isInteger(d) || !offered.includes(d))) return { error: "errDistanceInvalid" };
    wanted = requested;
  } else {
    if (requested.length) return { error: "errDistanceInvalid" };
    wanted = [null];
  }

  // `*` so this keeps working before 0051 adds distance_m (see src/lib/content/state.ts).
  const { data: existing, error: readErr } = await supabase
    .from("tournament_registrations")
    .select("*")
    .eq("tournament_id", input.tournament.id)
    .eq("athlete_id", input.athleteId)
    .eq("discipline_id", input.disciplineId);
  if (readErr) {
    console.error("[tournament-entries] read", readErr.code, readErr.message);
    return { error: "failed" };
  }
  const taken = new Set(
    ((existing ?? []) as { distance_m?: number | null }[]).map((r) => (r.distance_m == null ? null : Number(r.distance_m))),
  );
  const toAdd = wanted.filter((d) => !taken.has(d));
  if (!toAdd.length) return { error: "already" };

  // max_participants counts athletes (0051). App-side check through a DB helper (an athlete cannot
  // count other athletes' rows under RLS); the trigger re-checks under a lock. Skipped before 0051.
  const { data: room, error: roomErr } = await supabase.rpc("tournament_has_room", {
    p_tournament: input.tournament.id,
    p_athlete: input.athleteId,
  });
  if (!roomErr && room === false) return { error: "errTournamentFull" };
  if (roomErr && roomErr.code !== "PGRST202") console.error("[tournament-entries] room", roomErr.code, roomErr.message);

  const { error } = await supabase.from("tournament_registrations").insert(
    toAdd.map((d) => ({
      tournament_id: input.tournament.id,
      athlete_id: input.athleteId,
      discipline_id: input.disciplineId,
      registered_by: input.registeredBy,
      status: "pending",
      // Only sent for distance tournaments, so legacy tournaments work before 0051 is applied.
      ...(d == null ? {} : { distance_m: d }),
    })),
  );
  if (error) return { error: entryErrorCode(error) };
  return { ok: true, added: toAdd.length };
}

/** DB error → UI error code (translated under `errors.*`). Never returns Supabase's message. */
export function entryErrorCode(error: { code?: string; message?: string }): string {
  const msg = error.message ?? "";
  if (error.code === "23505") return "already";
  if (msg.includes("distance_required")) return "errDistanceRequired";
  if (msg.includes("distance_invalid")) return "errDistanceInvalid";
  if (msg.includes("tournament_full")) return "errTournamentFull";
  if (msg.includes("not_branch_athlete")) return "not-branch-athlete";
  if (error.code === "PGRST204" || error.code === "42703") return "errDbOutdated";
  console.error("[tournament-entries] insert", error.code, msg);
  return "failed";
}

/** Pages that show registrations / amounts due — revalidated with the locale segment. */
export function tournamentEntryPaths(): string[] {
  return [
    "/[locale]/tournaments/[slug]",
    "/[locale]/athlete/tournaments",
    "/[locale]/coach/register",
    "/[locale]/coach/scoring",
    "/[locale]/judge/scoring",
    "/[locale]/checkout",
  ];
}
