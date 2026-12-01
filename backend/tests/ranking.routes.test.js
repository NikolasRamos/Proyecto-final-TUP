import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";

import app from "../app.js";
import Team from "../models/Team.js";
import Tournament from "../models/Tournament.js";
import TournamentIndividualRegistration from "../models/TournamentIndividualRegistration.js";
import TournamentInitialDraw from "../models/TournamentInitialDraw.js";
import TournamentRegistration from "../models/TournamentRegistration.js";
import TournamentRegistrationMember from "../models/TournamentRegistrationMember.js";
import User from "../models/user.js";

function mockFinishedDraws(entries) {
  const tournaments = vi.spyOn(Tournament, "findAll").mockResolvedValue(
    entries.map(({ tournamentId, draw }) => ({
      id: tournamentId,
      modality: draw.format,
      swissRounds: draw.sections.length,
    })),
  );
  vi.spyOn(TournamentInitialDraw, "findAll").mockResolvedValue(entries);
  return tournaments;
}

function freeForAllDraw(participationKey, winnerId, loserId) {
  return {
    format: "free_for_all",
    sections: [
      { slots: [{ kind: "match", [participationKey]: [winnerId, loserId] }] },
    ],
    freeForAllResult: { method: "elimination", eliminatedIds: [loserId] },
  };
}

afterEach(() => vi.restoreAllMocks());

describe("Ranking público", () => {
  it("reconoce títulos de los seis formatos y conserva el puesto al buscar", async () => {
    const teams = [11, 12, 13, 14].map((id) => ({ id, name: String(id) }));
    const swiss = {
      format: "swiss",
      teams,
      sections: [
        {
          slots: [
            { kind: "match", teamIds: [11, 13] },
            { kind: "match", teamIds: [12, 14] },
          ],
        },
      ],
      results: [
        { roundIndex: 0, matchIndex: 0, winnerId: 11, score: [2, 1] },
        { roundIndex: 0, matchIndex: 1, winnerId: 12, score: [2, 1] },
      ],
    };
    const knockout = {
      format: "single_elimination",
      sections: [{ slots: [{ kind: "match", teamIds: [11, 13] }] }],
      results: [{ roundIndex: 0, matchIndex: 0, winnerId: 11 }],
    };
    const tournaments = mockFinishedDraws([
      { tournamentId: 1, draw: knockout },
      {
        tournamentId: 2,
        draw: {
          format: "groups_playoff",
          sections: [{ slots: [{ kind: "group", teamIds: [11, 12, 13, 14] }] }],
          playoffSections: knockout.sections,
          results: knockout.results,
        },
      },
      { tournamentId: 3, draw: { ...knockout, format: "gauntlet" } },
      { tournamentId: 4, draw: swiss },
      {
        tournamentId: 5,
        draw: {
          ...swiss,
          swissTieBreaks: [
            { order: [12, 11], reason: "Desempate reglamentario" },
          ],
        },
      },
      { tournamentId: 6, draw: freeForAllDraw("teamIds", 12, 14) },
      {
        tournamentId: 7,
        draw: {
          format: "league",
          teams,
          sections: [
            {
              slots: [
                { kind: "match", teamIds: [11, 12] },
                { kind: "match", teamIds: [13, 14] },
              ],
            },
          ],
          leagueResults: [0, 1, 2].flatMap((roundIndex) =>
            [0, 1].map((matchIndex) => ({
              roundIndex,
              matchIndex,
              score: matchIndex === 0 ? [2, 0] : [0, 0],
            })),
          ),
        },
      },
      { tournamentId: 8, draw: { ...knockout, results: [] } },
    ]);
    vi.spyOn(Team, "findAll").mockResolvedValue([
      { id: 11, name: "Los Halcones" },
      { id: 12, name: "Cóndores" },
    ]);

    const response = await request(app).get("/api/ranking?category=teams");
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([
      { id: 11, name: "Los Halcones", titles: 5, rank: 1 },
      { id: 12, name: "Cóndores", titles: 3, rank: 2 },
    ]);
    expect(tournaments.mock.calls[0][0].where).toEqual({
      status: "finished",
      isTeamTournament: true,
      isArchived: false,
    });
    const filtered = await request(app).get(
      "/api/ranking?category=teams&search=condor&limit=1",
    );
    expect(filtered.body.data).toEqual([response.body.data[1]]);
    expect(filtered.body.pagination).toEqual({
      page: 1,
      limit: 1,
      total: 1,
      totalPages: 1,
    });
  });

  it("acumula títulos individuales por cuenta aunque cambie el ID de inscripción", async () => {
    mockFinishedDraws([
      { tournamentId: 1, draw: freeForAllDraw("participantIds", 101, 99) },
      { tournamentId: 2, draw: freeForAllDraw("participantIds", 102, 98) },
    ]);
    vi.spyOn(TournamentIndividualRegistration, "findAll").mockResolvedValue([
      { id: 101, userId: 17, tournamentId: 1 },
      { id: 102, userId: 17, tournamentId: 2 },
    ]);
    const names = vi
      .spyOn(User, "findAll")
      .mockResolvedValue([
        { idUsuario: 17, nombre: "Sofía", email: "privado@example.test" },
      ]);
    const response = await request(app).get("/api/ranking");
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([
      { id: 17, name: "Sofía", titles: 2, rank: 1 },
    ]);
    expect(names.mock.calls[0][0].attributes).toEqual(["idUsuario", "nombre"]);
  });

  it("otorga títulos solo al plantel de la inscripción campeona y comparte puestos", async () => {
    mockFinishedDraws([
      { tournamentId: 1, draw: freeForAllDraw("teamIds", 11, 12) },
      { tournamentId: 2, draw: freeForAllDraw("teamIds", 12, 11) },
    ]);
    vi.spyOn(TournamentRegistration, "findAll").mockResolvedValue([
      { id: 31, tournamentId: 1, teamId: 11 },
      { id: 32, tournamentId: 1, teamId: 12 },
      { id: 33, tournamentId: 2, teamId: 12 },
    ]);
    const members = vi
      .spyOn(TournamentRegistrationMember, "findAll")
      .mockResolvedValue([
        { registrationId: 31, userId: 50 },
        { registrationId: 31, userId: 51 },
        { registrationId: 33, userId: 50 },
        { registrationId: 33, userId: 52 },
      ]);
    vi.spyOn(User, "findAll").mockResolvedValue([
      { idUsuario: 50, nombre: "Lucía" },
      { idUsuario: 51, nombre: "Anna" },
      { idUsuario: 52, nombre: "Bruno" },
    ]);
    const response = await request(app).get(
      "/api/ranking?category=team-players&limit=2&page=2",
    );
    expect(response.status).toBe(200);
    expect(members.mock.calls[0][0].where).toEqual({
      registrationId: [31, 33],
    });
    expect(response.body.data).toEqual([
      { id: 52, name: "Bruno", titles: 1, rank: 2 },
    ]);
    expect(response.body.pagination.total).toBe(3);
  });

  it("rechaza categorías inválidas y acepta un ranking vacío", async () => {
    const tournaments = mockFinishedDraws([]);
    expect(
      (await request(app).get("/api/ranking?category=invalid")).status,
    ).toBe(400);
    expect(tournaments).not.toHaveBeenCalled();
    const response = await request(app).get(
      "/api/ranking?category=team-players",
    );
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
  });
});
