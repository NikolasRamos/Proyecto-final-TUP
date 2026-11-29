import { describe, expect, it } from "vitest";

import { withLeagueFixture } from "../strategies/tournament-formats/league-fixture.js";
import { getTournamentFormatStrategy } from "../strategies/tournament-formats/tournament-format-strategy.registry.js";

describe("distribución del sorteo inicial", () => {
  const teamIds = [51, 23, 41, 19, 33];
  const groupConfiguration = {
    groupCount: 2,
    playoffSpots: 4,
    maxParticipantsPerGroup: 3,
  };

  it.each([
    ["single_elimination", {}, ["bye", "bye", "bye", "match"]],
    ["groups_playoff", groupConfiguration, ["group", "group"]],
    ["swiss", { swissRounds: 4 }, ["bye", "match", "match"]],
    ["free_for_all", {}, ["match"]],
    ["gauntlet", {}, ["match", "queue"]],
  ])("ordena cada equipo una sola vez en %s", (format, tournament, kinds) => {
    const result = getTournamentFormatStrategy(format).initialDraw(
      tournament,
      teamIds,
    );
    const slots = result.sections.flatMap(({ slots }) => slots);

    expect(slots.map(({ kind }) => kind)).toEqual(kinds);
    expect(slots.flatMap(({ teamIds }) => teamIds).toSorted()).toEqual(
      teamIds.toSorted(),
    );
  });

  it.each([4, 5])(
    "programa un cruce por pareja en una Liga de %i inscritos",
    (count) => {
      const ids = teamIds.slice(0, count);
      const { sections } = getTournamentFormatStrategy("league").initialDraw(
        {},
        ids,
      );
      expect(sections).toHaveLength(count - 1 + (count % 2));
      const matches = [];
      const byes = [];
      for (const { slots } of sections) {
        expect(slots.flatMap((slot) => slot.teamIds).toSorted()).toEqual(
          ids.toSorted(),
        );
        for (const slot of slots) {
          if (slot.kind === "match")
            matches.push(slot.teamIds.toSorted().join(":"));
          else byes.push(...slot.teamIds);
        }
      }
      expect(new Set(matches).size).toBe((count * (count - 1)) / 2);
      expect(matches).toHaveLength(new Set(matches).size);
      expect(byes.toSorted()).toEqual(count % 2 === 1 ? ids.toSorted() : []);
    },
  );

  it("completa el fixture de una Liga individual sin cambiar su primera fecha", () => {
    const first = {
      title: "Fecha 1",
      slots: [
        { kind: "bye", participantIds: [86] },
        { kind: "match", participantIds: [77, 94] },
      ],
    };
    const draw = { format: "league", participants: [], sections: [first] };
    const completed = withLeagueFixture(draw);
    expect(completed.sections[0]).toEqual(first);
    expect(completed.sections).toHaveLength(3);
    expect(withLeagueFixture(completed)).toBe(completed);
    expect(draw.sections).toEqual([first]);
  });

  it("equilibra los grupos sin exigir que se completen los cupos", () => {
    const result = getTournamentFormatStrategy("groups_playoff").initialDraw(
      groupConfiguration,
      teamIds,
    );
    expect(result.sections.map(({ slots }) => slots[0].teamIds)).toEqual([
      [51, 41, 33],
      [23, 19],
    ]);
  });

  it("detecta si los inscritos no alcanzan para el playoff", () => {
    expect(
      getTournamentFormatStrategy("groups_playoff").initialDraw(
        groupConfiguration,
        teamIds.slice(0, 3),
      ),
    ).toEqual({
      error: expect.stringContaining("4 equipos inscritos"),
    });
  });

  it("detecta si las rondas suizas exceden los rivales disponibles", () => {
    expect(
      getTournamentFormatStrategy("swiss").initialDraw(
        { swissRounds: 5 },
        teamIds,
      ),
    ).toEqual({
      error: expect.stringContaining("rivales distintos"),
    });
  });
});
