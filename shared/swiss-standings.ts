import {
  swissResultKey,
  swissResultsByKey,
  swissSlotIds,
  type SwissSlot,
} from "./swiss-results.js";
import type { ScoredMatchResult } from "./scored-match.js";

type Entrant = { id: number; name: string };
type Standing = Entrant & {
  points: number;
  wins: number;
  scoredPoints: number;
};

export interface SwissStandingGroup {
  place: number;
  points: number;
  scoredPoints: number;
  entrants: Standing[];
}

export interface SwissTieBreak {
  order: number[];
  reason: string;
}

export interface SwissTieBreakDecision {
  entrantIds: number[];
  points: number;
  scoredPoints: number;
  expected: SwissTieBreak | null;
  tieBreak: SwissTieBreak | null;
}

type SwissStandingsDraw = {
  sections: readonly { slots: readonly SwissSlot[] }[];
  results?: readonly ScoredMatchResult[];
} & ({ teams: readonly Entrant[] } | { participants: readonly Entrant[] });

export function swissStandingGroups(
  draw: SwissStandingsDraw,
  finalRanking: boolean,
) {
  const entrants = "teams" in draw ? draw.teams : draw.participants;
  const standings = new Map(
    entrants.map((entrant) => [
      entrant.id,
      { ...entrant, points: 0, wins: 0, scoredPoints: 0 },
    ]),
  );
  const results = swissResultsByKey(draw.results);

  draw.sections.forEach(({ slots }, roundIndex) => {
    slots.forEach((slot, matchIndex) => {
      const ids = swissSlotIds(slot);
      if (slot.kind === "bye") {
        const entrant = standings.get(ids[0]);
        if (entrant) entrant.points += 1;
        return;
      }
      const result = results.get(swissResultKey(roundIndex, matchIndex));
      if (slot.kind !== "match" || !result || !ids.includes(result.winnerId))
        return;

      const winner = standings.get(result.winnerId);
      if (winner) {
        winner.points += 1;
        winner.wins += 1;
      }
      ids.forEach((id, side) => {
        const entrant = standings.get(id);
        if (entrant) entrant.scoredPoints += result.score?.[side] ?? 0;
      });
    });
  });

  const ranking = [...standings.values()].sort(
    (a, b) =>
      b.points - a.points ||
      (finalRanking ? b.scoredPoints - a.scoredPoints : 0),
  );
  const groups: SwissStandingGroup[] = [];
  ranking.forEach((entry, index) => {
    const previous = groups.at(-1);
    if (
      previous?.points === entry.points &&
      (!finalRanking || previous.scoredPoints === entry.scoredPoints)
    ) {
      previous.entrants.push(entry);
    } else {
      groups.push({
        place: index + 1,
        points: entry.points,
        scoredPoints: entry.scoredPoints,
        entrants: [entry],
      });
    }
  });
  return groups;
}

export function sameSwissEntrants(a: readonly number[], b: readonly number[]) {
  const ids = new Set(a);
  return (
    a.length === b.length &&
    ids.size === a.length &&
    new Set(b).size === b.length &&
    b.every((id) => ids.has(id))
  );
}

export function findSwissTieBreak(
  group: SwissStandingGroup,
  breaks: readonly SwissTieBreak[] = [],
) {
  const ids = group.entrants.map(({ id }) => id);
  return breaks.find(({ order }) => sameSwissEntrants(ids, order)) ?? null;
}
