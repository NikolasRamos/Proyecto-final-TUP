import { describe, expect, it } from "vitest";

import { swissStandingGroups } from "../../shared/swiss-standings.js";

describe("clasificación del Suizo", () => {
  it("usa tantos a favor al completar las rondas y conserva los puestos compartidos", () => {
    const draw = {
      teams: ["A", "B", "C", "D", "E"].map((name, index) => ({
        id: index + 1,
        name,
      })),
      sections: [
        {
          slots: [
            { kind: "match", teamIds: [1, 2] },
            { kind: "match", teamIds: [3, 4] },
            { kind: "bye", teamIds: [5] },
          ],
        },
      ],
      results: [
        { roundIndex: 0, matchIndex: 0, winnerId: 1, score: [8, 1] },
        { roundIndex: 0, matchIndex: 1, winnerId: 3, score: [4, 1] },
      ],
    };
    const positions = (finalRanking) =>
      swissStandingGroups(draw, finalRanking).map(({ place, entrants }) => [
        place,
        entrants.map(({ id }) => id),
      ]);

    expect(positions(false)).toEqual([
      [1, [1, 3, 5]],
      [4, [2, 4]],
    ]);
    expect(positions(true)).toEqual([
      [1, [1]],
      [2, [3]],
      [3, [5]],
      [4, [2, 4]],
    ]);
    expect(swissStandingGroups(draw, true)[2].entrants[0]).toMatchObject({
      points: 1,
      scoredPoints: 0,
      wins: 0,
    });
  });
});
