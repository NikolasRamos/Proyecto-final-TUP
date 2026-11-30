import {
  swissResultKey,
  swissResultsByKey,
  swissSlotIds,
} from "../../../shared/swiss-results.js";
import { completeLeagueSections } from "./league-fixture.js";

function pairCost([left, right], points) {
  if (left === null || right === null) return points.get(left ?? right);
  const gap = points.get(left) - points.get(right);
  return gap * gap;
}

function roundCost(pairs, points) {
  return pairs.reduce((total, pair) => total + pairCost(pair, points), 0);
}

function partners(pairs) {
  return new Map(
    pairs.flatMap(([left, right]) => [
      [left, right],
      [right, left],
    ]),
  );
}

// Swapping a whole alternating cycle keeps both rounds fully paired and
// leaves every unused matchup available exactly once in the remaining pool.
function improveRound(current, alternate, points) {
  const currentPartners = partners(current);
  const alternatePartners = partners(alternate);
  const visited = new Set();
  const preferred = [];
  const remaining = [];

  for (const [start] of current) {
    if (visited.has(start)) continue;
    const originalCycle = [];
    const alternateCycle = [];
    let left = start;
    do {
      const right = currentPartners.get(left);
      const next = alternatePartners.get(right);
      originalCycle.push([left, right]);
      alternateCycle.push([next, right]);
      visited.add(left);
      visited.add(right);
      left = next;
    } while (left !== start);

    if (roundCost(alternateCycle, points) < roundCost(originalCycle, points)) {
      preferred.push(...alternateCycle);
      remaining.push(...originalCycle);
    } else {
      preferred.push(...originalCycle);
      remaining.push(...alternateCycle);
    }
  }
  return [preferred, remaining];
}

function takeRound(pool, points) {
  const costs = pool.map((round) => roundCost(round, points));
  const index = costs.reduce(
    (best, cost, current) => (cost < costs[best] ? current : best),
    0,
  );
  let [round] = pool.splice(index, 1);
  for (let i = 0; i < pool.length && roundCost(round, points) > 0; i += 1) {
    [round, pool[i]] = improveRound(round, pool[i], points);
  }
  return round;
}

export function nextSwissSection(draw) {
  const idsKey = "teams" in draw ? "teamIds" : "participantIds";
  const [opener] = draw.sections;
  const points = new Map(
    opener.slots.flatMap((slot) => swissSlotIds(slot).map((id) => [id, 0])),
  );
  const pool = completeLeagueSections(opener, idsKey)
    .slice(1)
    .map(({ slots }) =>
      slots.map((slot) => {
        const [left, right] = swissSlotIds(slot);
        return [left, right ?? null];
      }),
    );
  const results = swissResultsByKey(draw.results);
  let pairs;

  // Replaying confirmed rounds reconstructs the unused pairing pool without
  // storing or publishing fixtures for rounds that haven't been decided yet.
  draw.sections.forEach(({ slots }, roundIndex) => {
    slots.forEach((slot, matchIndex) => {
      const winner =
        slot.kind === "bye"
          ? swissSlotIds(slot)[0]
          : results.get(swissResultKey(roundIndex, matchIndex))?.winnerId;
      if (winner !== undefined) points.set(winner, points.get(winner) + 1);
    });
    pairs = takeRound(pool, points);
  });

  return {
    title: `Ronda ${draw.sections.length + 1}`,
    slots: pairs.map(([left, right]) =>
      left === null || right === null
        ? { kind: "bye", [idsKey]: [left ?? right] }
        : { kind: "match", [idsKey]: [left, right] },
    ),
  };
}
