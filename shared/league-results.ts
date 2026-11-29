export type LeagueScore = [number, number];

export interface LeagueResult {
  roundIndex: number;
  matchIndex: number;
  score: LeagueScore;
}

export interface LeagueResultDecision {
  roundIndex: number;
  matchIndex: number;
  score: LeagueScore | null;
  expectedScore: LeagueScore | null;
}

export const MAX_LEAGUE_SCORE = 2_147_483_647;

export function leagueScoresMatch(
  left: LeagueScore | null,
  right: LeagueScore | null,
) {
  if (left === null || right === null) return left === right;
  return left[0] === right[0] && left[1] === right[1];
}

export function leagueMatchKey(roundIndex: number, matchIndex: number) {
  return `${roundIndex}:${matchIndex}`;
}

export function leagueScoresByMatch(results: readonly LeagueResult[] = []) {
  return new Map(
    results.map(({ roundIndex, matchIndex, score }) => [
      leagueMatchKey(roundIndex, matchIndex),
      score,
    ]),
  );
}

type Fixture = readonly { slots: readonly { kind: string }[] }[];

export type FixtureSlot = { kind: string } & (
  { teamIds: number[] } | { participantIds: number[] }
);
export type FixtureSection = { title: string; slots: FixtureSlot[] };
export type FixtureEntrant = { id: number; name: string };

export function fixtureSlotIds(slot: FixtureSlot) {
  return "teamIds" in slot ? slot.teamIds : slot.participantIds;
}

type Standing = { points: number; difference: number; for: number };

export function compareLeagueStandings(a: Standing, b: Standing) {
  return b.points - a.points || b.difference - a.difference || b.for - a.for;
}

export function leagueStandings(
  entrants: readonly FixtureEntrant[],
  sections: readonly FixtureSection[],
  scores: ReadonlyMap<string, LeagueScore>,
) {
  const standings = new Map(
    entrants.map((entrant) => [
      entrant.id,
      {
        ...entrant,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        for: 0,
        against: 0,
        points: 0,
      },
    ]),
  );

  sections.forEach(({ slots }, roundIndex) => {
    slots.forEach((slot, matchIndex) => {
      if (slot.kind !== "match") return;
      const score = scores.get(leagueMatchKey(roundIndex, matchIndex));
      const [leftId, rightId] = fixtureSlotIds(slot);
      const left = standings.get(leftId);
      const right = standings.get(rightId);
      if (!score || !left || !right) return;
      const [leftScore, rightScore] = score;

      left.played += 1;
      right.played += 1;
      left.for += leftScore;
      left.against += rightScore;
      right.for += rightScore;
      right.against += leftScore;

      if (leftScore === rightScore) {
        left.drawn += 1;
        right.drawn += 1;
        left.points += 1;
        right.points += 1;
      } else {
        const [winner, loser] =
          leftScore > rightScore ? [left, right] : [right, left];
        winner.won += 1;
        winner.points += 3;
        loser.lost += 1;
      }
    });
  });

  return [...standings.values()]
    .map((entrant) => ({
      ...entrant,
      difference: entrant.for - entrant.against,
    }))
    .sort(compareLeagueStandings);
}

export function firstPendingLeagueRound(
  sections: Fixture,
  scores: ReadonlyMap<string, LeagueScore>,
) {
  return sections.findIndex(({ slots }, roundIndex) =>
    slots.some(
      ({ kind }, matchIndex) =>
        kind === "match" && !scores.has(leagueMatchKey(roundIndex, matchIndex)),
    ),
  );
}

export function isLeagueComplete(
  sections: Fixture,
  results: readonly LeagueResult[] = [],
) {
  return (
    sections.length >= 3 &&
    firstPendingLeagueRound(sections, leagueScoresByMatch(results)) === -1
  );
}
