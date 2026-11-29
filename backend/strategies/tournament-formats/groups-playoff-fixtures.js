import { fixtureSlotIds } from "../../../shared/league-results.js";
import { completeLeagueSections } from "./league-fixture.js";
import { pairFirstRound } from "./pair-first-round.js";

export function withGroupFixtures(draw) {
  if (draw.format !== "groups_playoff") return draw;
  const idsKey = "teams" in draw ? "teamIds" : "participantIds";
  const groupFixtures = draw.sections.map(({ slots }) => {
    const ids = slots.flatMap(fixtureSlotIds);
    if (ids.length < 2) return [];
    return completeLeagueSections(
      {
        title: "Fecha 1",
        slots: pairFirstRound(ids).map(({ kind, teamIds }) => ({
          kind,
          [idsKey]: teamIds,
        })),
      },
      idsKey,
    );
  });
  return { ...draw, groupFixtures };
}

export function seedGroupPlayoff(groups, idsKey) {
  const slots = [];
  const qualifiers = groups[0].length;
  for (let seed = 0; seed < Math.ceil(qualifiers / 2); seed += 1) {
    const oppositeSeed = qualifiers - 1 - seed;
    for (let index = 0; index < groups.length; index += 1) {
      if (seed === oppositeSeed && index % 2 !== 0) continue;
      slots.push({
        kind: "match",
        [idsKey]: [groups[index][seed], groups[index ^ 1][oppositeSeed]],
      });
    }
  }
  return [{ title: "Playoff", slots }];
}
