type Entrants = [number | null, number | null];
export type KnockoutScore = [number, number];
export const MAX_KNOCKOUT_SCORE = 2_147_483_647;
export const MAX_TIE_BREAK_REASON_LENGTH = 500;

export interface KnockoutSeed {
  entrants: Entrants;
  bye: boolean;
}

export interface KnockoutResult {
  roundIndex: number;
  matchIndex: number;
  winnerId: number;
  score?: KnockoutScore;
  tieBreakReason?: string;
}

export interface KnockoutMatch extends KnockoutSeed {
  winnerId: number | null;
  result?: KnockoutResult;
}

export type KnockoutDecision = {
  roundIndex: number;
  matchIndex: number;
  expectedWinnerId: number | null;
  entrantIds: [number, number];
} & (
  | { winnerId: null }
  | { winnerId: number; score: KnockoutScore; tieBreakReason?: string }
);

export function knockoutScoreWinner(
  ids: [number, number],
  [left, right]: KnockoutScore,
) {
  if (left === right) return null;
  return ids[left > right ? 0 : 1];
}

type DrawSlot = { kind: string } & (
  { teamIds: number[] } | { participantIds: number[] }
);

function knockoutSeedsFromDraw(slots: readonly DrawSlot[]): KnockoutSeed[] {
  return slots.map((slot) => {
    const ids = "teamIds" in slot ? slot.teamIds : slot.participantIds;
    return {
      entrants: [ids[0] ?? null, ids[1] ?? null],
      bye: slot.kind === "bye",
    };
  });
}

export function buildKnockoutRounds(
  firstRound: KnockoutSeed[],
  results: readonly KnockoutResult[] = [],
) {
  const byMatch = new Map(
    results.map((result) => [
      `${result.roundIndex}/${result.matchIndex}`,
      result,
    ]),
  );
  const rounds: KnockoutMatch[][] = [];
  let seeds = firstRound;

  while (seeds.length) {
    const matches = seeds.map((seed, matchIndex) => {
      const recorded = byMatch.get(`${rounds.length}/${matchIndex}`);
      const result =
        !seed.bye &&
        recorded &&
        seed.entrants.every((id) => id !== null) &&
        seed.entrants.includes(recorded.winnerId)
          ? recorded
          : undefined;
      return {
        ...seed,
        winnerId: seed.bye ? seed.entrants[0] : (result?.winnerId ?? null),
        result,
      };
    });
    rounds.push(matches);
    if (matches.length === 1) break;
    seeds = Array.from(
      { length: Math.ceil(matches.length / 2) },
      (_, index) => ({
        entrants: [
          matches[2 * index].winnerId,
          matches[2 * index + 1]?.winnerId ?? null,
        ],
        bye: false,
      }),
    );
  }

  return rounds;
}

export function knockoutRoundsFromDraw(draw: {
  sections: readonly { slots: readonly DrawSlot[] }[];
  results?: readonly KnockoutResult[];
}) {
  return buildKnockoutRounds(
    knockoutSeedsFromDraw(draw.sections[0]?.slots ?? []),
    draw.results,
  );
}

export function canUndoKnockoutResult(
  rounds: KnockoutMatch[][],
  roundIndex: number,
  matchIndex: number,
) {
  const match = rounds[roundIndex]?.[matchIndex];
  return Boolean(
    match &&
    !match.bye &&
    match.winnerId !== null &&
    !rounds[roundIndex + 1]?.[Math.floor(matchIndex / 2)]?.winnerId,
  );
}
