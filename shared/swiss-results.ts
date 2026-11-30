import type { ScoredMatchResult } from "./scored-match.js";

export type SwissSlot = { kind: string } & (
  { teamIds: number[] } | { participantIds: number[] }
);

export function swissSlotIds(slot: SwissSlot) {
  return "teamIds" in slot ? slot.teamIds : slot.participantIds;
}

type SwissDraw = {
  sections: readonly { slots: readonly SwissSlot[] }[];
  results?: readonly ScoredMatchResult[];
};

export function swissResultKey(roundIndex: number, matchIndex: number) {
  return `${roundIndex}/${matchIndex}`;
}

export function swissResultsByKey(results: readonly ScoredMatchResult[] = []) {
  return new Map(
    results.map((result) => [
      swissResultKey(result.roundIndex, result.matchIndex),
      result,
    ]),
  );
}

export function isSwissRoundComplete(draw: SwissDraw, roundIndex: number) {
  const slots = draw.sections[roundIndex]?.slots;
  if (!slots?.some((slot) => slot.kind === "match")) return false;
  const results = swissResultsByKey(draw.results);
  return slots.every(
    (slot, matchIndex) =>
      slot.kind === "bye" ||
      (slot.kind === "match" &&
        swissSlotIds(slot).includes(
          results.get(swissResultKey(roundIndex, matchIndex))?.winnerId ?? 0,
        )),
  );
}

export function isSwissComplete(draw: SwissDraw, roundLimit: number) {
  return (
    roundLimit > 0 &&
    draw.sections.length === roundLimit &&
    isSwissRoundComplete(draw, roundLimit - 1)
  );
}
