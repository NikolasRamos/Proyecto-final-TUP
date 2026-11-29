import { describe, expect, it } from "vitest";

import { getTournamentFormatStrategy } from "../strategies/tournament-formats/tournament-format-strategy.registry.js";

describe("distribución del sorteo inicial", () => {
  const teamIds = [51, 23, 41, 19, 33];
  const groupConfiguration = {
    groupCount: 2,
    playoffSpots: 4,
    maxParticipantsPerGroup: 3,
  };

  it.each([
    ["league", {}, ["bye", "match", "match"]],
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
