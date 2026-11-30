import { fixtureSlotIds, type FixtureSection } from "./league-results.js";

export const FREE_FOR_ALL_WIN_METHODS = ["points", "elimination"] as const;
export type FreeForAllWinMethod = (typeof FREE_FOR_ALL_WIN_METHODS)[number];
export const DEFAULT_FREE_FOR_ALL_WIN_METHOD: FreeForAllWinMethod =
  "elimination";

export const FREE_FOR_ALL_WIN_METHOD_LABELS: Record<
  FreeForAllWinMethod,
  string
> = {
  points: "Por puntos",
  elimination: "Por eliminación",
};

export interface FreeForAllScore {
  entrantId: number;
  points: number;
}

type PointsResult = {
  method: "points";
  scores: FreeForAllScore[];
  winnerId: number;
  tieBreakReason?: string;
};

export type FreeForAllResult = { revision: number } & (
  PointsResult | { method: "elimination"; eliminatedIds: number[] }
);

export type FreeForAllDecision = { expectedRevision: number } & (
  | {
      kind: "scores";
      scores: FreeForAllScore[];
      tieBreak?: { winnerId: number; reason: string };
    }
  | { kind: "eliminate"; entrantId: number }
  | { kind: "undo_elimination" }
);

export function freeForAllEntrantIds(sections: readonly FixtureSection[]) {
  const slot = sections[0]?.slots[0];
  return slot?.kind === "match" ? fixtureSlotIds(slot) : [];
}

export function freeForAllLeaders(scores: readonly FreeForAllScore[]) {
  const best = scores.reduce(
    (highest, { points }) => Math.max(highest, points),
    -1,
  );
  return scores.filter(({ points }) => points === best);
}

export function freeForAllWinner(
  sections: readonly FixtureSection[],
  result?: FreeForAllResult,
): number | null {
  if (!result) return null;
  if (result.method === "points") return result.winnerId;
  const eliminated = new Set(result.eliminatedIds);
  const remaining = freeForAllEntrantIds(sections).filter(
    (id) => !eliminated.has(id),
  );
  return remaining.length === 1 ? remaining[0] : null;
}
