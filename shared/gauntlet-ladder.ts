import type { ScoredMatchResult } from "./scored-match.js";

type GauntletSlot = { kind: string } & (
  { teamIds: number[] } | { participantIds: number[] }
);

function slotIds(slot?: GauntletSlot) {
  if (!slot) return [];
  return "teamIds" in slot ? slot.teamIds : slot.participantIds;
}

export function gauntletStepsFromDraw(draw: {
  sections: readonly { slots: readonly GauntletSlot[] }[];
  results?: readonly ScoredMatchResult[];
}) {
  const slots = draw.sections[0]?.slots ?? [];
  const initial = slotIds(slots.find(({ kind }) => kind === "match"));
  if (initial.length !== 2) return [];

  const challengers = [
    initial[1],
    ...slotIds(slots.find(({ kind }) => kind === "queue")),
  ];
  const results = new Map(
    draw.results
      ?.filter(({ matchIndex }) => matchIndex === 0)
      .map((result) => [result.roundIndex, result]),
  );
  let incumbent: number | null = initial[0];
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
