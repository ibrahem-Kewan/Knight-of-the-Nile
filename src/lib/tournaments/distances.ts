/**
 * Shooting distances (مدى الرمي) a tournament can offer, in metres.
 * Several can be chosen for the same tournament. The DB (migration 0049) only guards the shape
 * (1–20 distinct values, 1–500 m); this list is what the form offers and what the actions accept.
 * To add a distance later: add it here — no migration needed.
 */
export const SHOOTING_DISTANCES = [6, 10, 12, 14, 16, 18, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100] as const;

const ALLOWED = new Set<number>(SHOOTING_DISTANCES);

/** Reads the repeated `shooting_distances` form field → sorted, unique, allowed metres. `null` if any value is invalid. */
export function parseDistances(values: FormDataEntryValue[]): number[] | null {
  const out = new Set<number>();
  for (const v of values) {
    const n = Number(v);
    if (!Number.isInteger(n) || !ALLOWED.has(n)) return null;
    out.add(n);
  }
  return [...out].sort((a, b) => a - b);
}

/** Normalises a DB value (maybe null / missing column) to a sorted number array. */
export function distancesOf(v: unknown): number[] {
  return Array.isArray(v) ? v.map(Number).filter(Number.isFinite).sort((a, b) => a - b) : [];
}

/**
 * Amount due for a tournament entry (PR-19): base fee + extra fee for every distance after the first.
 * Display only — the DB computes the real amount (tournament_fee_breakdown, migration 0051).
 */
export function amountDue(fees: unknown, extraFee: unknown, distanceCount: number): number {
  const base = Number(fees ?? 0) || 0;
  const extra = Number(extraFee ?? 0) || 0;
  return base + extra * Math.max(distanceCount - 1, 0);
}
