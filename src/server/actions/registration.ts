"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth/session";
import { insertTournamentEntries, tournamentEntryPaths } from "@/lib/tournaments/register";

type Res = { ok?: boolean; added?: number; error?: string };

/**
 * Athlete registers himself: one category + (PR-19) one or more of the tournament's shooting distances.
 * `distances` is optional for tournaments without distances (backward compatible).
 */
export async function registerToTournament(tournamentId: string, disciplineId: string, distances: number[] = []): Promise<Res> {
  const me = await getProfile();
  if (!me) return { error: "auth" };
  if (me.role !== "athlete" || me.status !== "active") return { error: "only-athletes" };
  if (!disciplineId) return { error: "no-discipline" };
  if (!Array.isArray(distances)) return { error: "invalid" };

  const supabase = await createClient();

  const { data: tour } = await supabase
    .from("tournaments")
    .select("*")
    .eq("id", tournamentId)
    .single();
  if (!tour) return { error: "closed" };
  const tt = tour as {
    id: string; status: string; audience: string | null; created_by: string | null;
    deleted_at: string | null; deletion_requested_at: string | null; shooting_distances?: unknown;
  };
  // Deleted or pending-deletion tournaments accept no new registrations (PR-11).
  if (tt.deleted_at || tt.deletion_requested_at || tt.status !== "registration_open") return { error: "closed" };

  // Branch-local tournament (PR-12): only current members of that branch's groups. DB trigger 0040 re-checks.
  const branchId = (tour as { branch_id?: string | null }).branch_id;
  if (branchId) {
    const { data: inBranch } = await supabase.rpc("is_branch_athlete", { b: branchId, a: me.id });
    if (!inBranch) return { error: "not-branch-athlete" };
  }

  // Coach-scoped tournaments: only the creating coach's own athletes may register.
  if (tt.audience === "coach_athletes" && tt.created_by) {
    const { data: link } = await supabase
      .from("coach_athletes")
      .select("id")
      .eq("coach_id", tt.created_by)
      .eq("athlete_id", me.id)
      .eq("is_current", true)
      .eq("status", "active")
      .maybeSingle();
    if (!link) return { error: "not-eligible" };
  }

  const res = await insertTournamentEntries(supabase, {
    tournament: tt,
    athleteId: me.id,
    disciplineId,
    registeredBy: me.id,
    distances,
  });
  if (res.error) return { error: res.error };

  for (const p of tournamentEntryPaths()) revalidatePath(p, "page");
  return { ok: true, added: res.added };
}
