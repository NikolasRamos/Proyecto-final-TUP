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
