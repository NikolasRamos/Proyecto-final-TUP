type Entrants = [number | null, number | null];

export interface KnockoutSeed {
  entrants: Entrants;
  bye: boolean;
}

export interface KnockoutResult {
  roundIndex: number;
  matchIndex: number;
  winnerId: number;
}

export interface KnockoutMatch extends KnockoutSeed {
  winnerId: number | null;
}

export interface KnockoutDecision {
  roundIndex: number;
  matchIndex: number;
  winnerId: number | null;
  expectedWinnerId: number | null;
  entrantIds: [number, number];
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
    results.map(({ roundIndex, matchIndex, winnerId }) => [
      `${roundIndex}/${matchIndex}`,
      winnerId,
    ]),
  );
  const rounds: KnockoutMatch[][] = [];
  let seeds = firstRound;

  while (seeds.length) {
    const matches = seeds.map((seed, matchIndex) => {
      const recorded = byMatch.get(`${rounds.length}/${matchIndex}`);
      const winnerId = seed.bye
        ? seed.entrants[0]
        : recorded !== undefined &&
            seed.entrants.every((id) => id !== null) &&
            seed.entrants.includes(recorded)
          ? recorded
          : null;
      return { ...seed, winnerId };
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
