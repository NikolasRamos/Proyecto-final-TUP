import type { ScoredMatchResult } from "./scored-match.js";

export type GauntletOrderDecision = { expectedRevision: number } & (
  | { kind: "opening"; entrantIds: [number, number] }
  | {
      kind: "challenger";
      roundIndex: number;
      entrantId: number;
      expectedIncumbentId: number;
    }
);

type GauntletSlot = { kind: string } & (
  { teamIds: number[] } | { participantIds: number[] }
);

function slotIds(slot?: GauntletSlot) {
  if (!slot) return [];
  return "teamIds" in slot ? slot.teamIds : slot.participantIds;
}

export function gauntletSeedOrder(draw: {
  sections: readonly { slots: readonly GauntletSlot[] }[];
}) {
  const slots = draw.sections[0]?.slots ?? [];
  const initial = slotIds(slots.find(({ kind }) => kind === "match"));
  if (initial.length !== 2) return [];

  return [...initial, ...slotIds(slots.find(({ kind }) => kind === "queue"))];
}

export function gauntletStepsFromDraw(draw: {
  sections: readonly { slots: readonly GauntletSlot[] }[];
  results?: readonly ScoredMatchResult[];
}) {
  const [openingEntrant, ...challengers] = gauntletSeedOrder(draw);
  const results = new Map(
    draw.results
      ?.filter(({ matchIndex }) => matchIndex === 0)
      .map((result) => [result.roundIndex, result]),
  );
  let incumbent: number | null = openingEntrant ?? null;
  const steps = [];
  for (const [index, challenger] of challengers.entries()) {
    const entrants: [number | null, number] = [incumbent, challenger];
    const recorded = results.get(index);
    const result: ScoredMatchResult | undefined =
      incumbent !== null && recorded && entrants.includes(recorded.winnerId)
        ? recorded
        : undefined;
    steps.push({ entrants, result });
    incumbent = result?.winnerId ?? null;
  }
  return steps;
}

export function gauntletStepLabel(index: number) {
  return index === 0 ? "Duelo inicial" : `Desafío ${index + 1}`;
}
