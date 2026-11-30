import { describe, expect, it } from "vitest";

import { pairFirstRound } from "../strategies/tournament-formats/pair-first-round.js";
import { nextSwissSection } from "../strategies/tournament-formats/swiss-pairings.js";

describe("emparejamientos del Suizo", () => {
  it("junta las victorias y derrotas de la apertura sin usar diferencias de marcador", () => {
    const draw = {
      participants: [],
      sections: [
        {
          title: "Ronda 1",
          slots: [
            { kind: "match", participantIds: [1, 2] },
            { kind: "match", participantIds: [3, 4] },
          ],
        },
      ],
      results: [
        { roundIndex: 0, matchIndex: 0, winnerId: 1, score: [7, 1] },
        { roundIndex: 0, matchIndex: 1, winnerId: 3, score: [2, 1] },
      ],
    };
    const round = nextSwissSection(draw);
    expect(round.title).toBe("Ronda 2");
    expect(
      round.slots
        .map((slot) => slot.participantIds.toSorted().join(":"))
        .toSorted(),
    ).toEqual(["1:3", "2:4"]);
  });

  it.each([4, 5, 8, 9, 16])(
    "conserva rivales distintos y partidas completas para %i inscritos",
    (count) => {
      const ids = Array.from({ length: count }, (_, index) => index + 1);
      const draw = {
        teams: [],
        sections: [{ title: "Ronda 1", slots: pairFirstRound(ids) }],
        results: [],
      };
      const pairs = new Set();
      const byes = new Set();

      for (let roundIndex = 0; roundIndex < count - 1; roundIndex += 1) {
        const { slots } = draw.sections[roundIndex];
        expect(
          slots.flatMap((slot) => slot.teamIds).toSorted((a, b) => a - b),
        ).toEqual(ids);
        slots.forEach(({ kind, teamIds }, matchIndex) => {
          if (kind === "bye") {
            expect(byes.has(teamIds[0])).toBe(false);
            byes.add(teamIds[0]);
          } else {
            const pairKey = teamIds.toSorted().join(":");
            expect(pairs.has(pairKey)).toBe(false);
            pairs.add(pairKey);
            draw.results.push({
              roundIndex,
              matchIndex,
              winnerId: teamIds[(roundIndex + matchIndex) % 2],
            });
          }
        });
        if (roundIndex + 1 < count - 1)
          draw.sections.push(nextSwissSection(draw));
      }
    },
  );
});
