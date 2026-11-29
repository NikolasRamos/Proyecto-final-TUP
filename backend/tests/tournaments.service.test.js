import { beforeEach, describe, expect, it, vi } from "vitest";
import { Op } from "sequelize";

import Tournament from "../models/Tournament.js";
import User from "../models/user.js";
import {
  createTournament,
  deleteTournament,
  getTournamentById,
  listTournaments,
  updateTournament,
  updateTournamentStatus,
} from "../services/tournaments.service.js";

vi.mock("../models/Tournament.js", () => ({
  default: {
    create: vi.fn(),
    findAndCountAll: vi.fn(),
    findByPk: vi.fn(),
  },
}));

vi.mock("../models/user.js", () => ({
  default: { findAll: vi.fn() },
}));

const { transaction, lock } = vi.hoisted(() => {
  const lock = "UPDATE";
  return { transaction: { LOCK: { UPDATE: lock } }, lock };
});

vi.mock("../config/database.js", async (importOriginal) => {
  const { default: database } = await importOriginal();
  vi.spyOn(database, "transaction").mockImplementation((work) =>
    work(transaction),
  );
  return { default: database };
});

describe("tournaments service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    User.findAll.mockResolvedValue([]);
  });

  it("delega la creacion al modelo", async () => {
    const tournamentData = { name: "Torneo de apertura" };
    const createdTournament = { id: 101, ...tournamentData };
    Tournament.create.mockResolvedValue(createdTournament);

    await expect(createTournament(tournamentData)).resolves.toBe(
      createdTournament,
    );
    expect(Tournament.create).toHaveBeenCalledWith(tournamentData);
  });

  it("lista los torneos mas recientes primero", async () => {
    const result = { count: 1, rows: [{ id: 101 }] };
    Tournament.findAndCountAll.mockResolvedValue(result);

    await expect(listTournaments({ page: 1, limit: 10 })).resolves.toBe(result);
    expect(Tournament.findAndCountAll).toHaveBeenCalledWith({
      where: {},
      order: [
        ["createdAt", "DESC"],
        ["id", "ASC"],
      ],
      limit: 10,
      offset: 0,
    });
  });

  it("busca, filtra, ordena y calcula el desplazamiento", async () => {
    const result = { count: 0, rows: [] };
    Tournament.findAndCountAll.mockResolvedValue(result);

    await expect(
      listTournaments({
        search: "apertura",
        status: "open",
        modality: "league",
        page: 3,
        limit: 5,
        sortBy: "name",
        order: "asc",
      }),
    ).resolves.toBe(result);
    const query = Tournament.findAndCountAll.mock.calls[0][0];

    expect(query).toEqual({
      where: {
        status: "open",
        modality: "league",
        [Op.or]: [
          { name: { [Op.iLike]: "%apertura%" } },
          { description: { [Op.iLike]: "%apertura%" } },
        ],
      },
      order: [
        ["name", "ASC"],
        ["id", "ASC"],
      ],
      limit: 5,
      offset: 10,
    });
  });

  it("busca un torneo por su clave primaria", async () => {
    const tournamentId = 101;
    const tournament = { id: tournamentId };
    Tournament.findByPk.mockResolvedValue(tournament);

    await expect(getTournamentById(tournamentId)).resolves.toBe(tournament);
    expect(Tournament.findByPk).toHaveBeenCalledWith(tournamentId);
  });

  it("incluye el nombre del organizador en el detalle", async () => {
    const tournament = { id: 101, organizerId: 3, organizerAccountId: 7 };
    Tournament.findByPk.mockResolvedValue(tournament);
    User.findAll.mockResolvedValue([{ idUsuario: 7, nombre: "Niko" }]);

    const result = await getTournamentById(101);

    expect(result.organizerName).toBe("Niko");
    expect(User.findAll).toHaveBeenCalledWith({
      attributes: ["idUsuario", "nombre"],
      where: { idUsuario: { [Op.in]: [7] } },
      raw: true,
    });
  });

  it("conserva un torneo histórico sin atribuirlo a otra cuenta", async () => {
    Tournament.findByPk.mockResolvedValue({
      id: 101,
      organizerId: 7,
      organizerAccountId: null,
    });

    const result = await getTournamentById(101);

    expect(result.organizerName).toBeNull();
    expect(User.findAll).not.toHaveBeenCalled();
  });

  it("actualiza un torneo existente", async () => {
    const tournamentId = 101;
    const tournamentData = { name: "Torneo actualizado" };
    const updatedTournament = { id: tournamentId, ...tournamentData };
    const tournament = {
      status: "draft",
      update: vi.fn().mockResolvedValue(updatedTournament),
    };
    Tournament.findByPk.mockResolvedValue(tournament);

    await expect(
      updateTournament(tournamentId, tournamentData),
    ).resolves.toEqual({
      outcome: "updated",
      tournament: updatedTournament,
    });
    expect(Tournament.findByPk).toHaveBeenCalledWith(tournamentId, {
      transaction,
      lock,
    });
    expect(tournament.update).toHaveBeenCalledWith(tournamentData, {
      transaction,
    });
  });

  it("no intenta actualizar un torneo inexistente", async () => {
    Tournament.findByPk.mockResolvedValue(null);

    await expect(
      updateTournament(101, { name: "Torneo actualizado" }),
    ).resolves.toEqual({ outcome: "not_found" });
  });

  it("bloquea cambios de participacion cuando las inscripciones ya abrieron", async () => {
    const tournament = {
      status: "open",
      maxParticipants: 16,
      isTeamTournament: true,
      minTeamMembers: 2,
      maxTeamMembers: 5,
      update: vi.fn(),
    };
    Tournament.findByPk.mockResolvedValue(tournament);

    await expect(
      updateTournament(101, {
        maxParticipants: 20,
        isTeamTournament: true,
        minTeamMembers: 2,
        maxTeamMembers: 5,
      }),
    ).resolves.toEqual({ outcome: "participation_locked" });
    expect(tournament.update).not.toHaveBeenCalled();
  });

  it("bloquea cambios de configuracion de grupos cuando las inscripciones ya abrieron", async () => {
    const tournament = {
      status: "open",
      modality: "groups_playoff",
      maxParticipants: 20,
      playoffSpots: 8,
      groupCount: 4,
      maxParticipantsPerGroup: 5,
      isTeamTournament: true,
      minTeamMembers: 2,
      maxTeamMembers: 5,
      update: vi.fn(),
    };
    Tournament.findByPk.mockResolvedValue(tournament);

    await expect(
      updateTournament(101, {
        modality: "groups_playoff",
        maxParticipants: 24,
        playoffSpots: 8,
        groupCount: 4,
        maxParticipantsPerGroup: 6,
        isTeamTournament: true,
        minTeamMembers: 2,
        maxTeamMembers: 5,
      }),
    ).resolves.toEqual({ outcome: "participation_locked" });
    expect(tournament.update).not.toHaveBeenCalled();
  });

  it("permite editar otros datos de un torneo abierto", async () => {
    const tournamentData = {
      name: "Torneo actualizado",
      maxParticipants: 16,
      isTeamTournament: true,
      minTeamMembers: 2,
      maxTeamMembers: 5,
    };
    const updatedTournament = { id: 101, ...tournamentData, status: "open" };
    const tournament = {
      status: "open",
      maxParticipants: 16,
      isTeamTournament: true,
      minTeamMembers: 2,
      maxTeamMembers: 5,
      update: vi.fn().mockResolvedValue(updatedTournament),
    };
    Tournament.findByPk.mockResolvedValue(tournament);

    await expect(updateTournament(101, tournamentData)).resolves.toEqual({
      outcome: "updated",
      tournament: updatedTournament,
    });
    expect(tournament.update).toHaveBeenCalledWith(tournamentData, {
      transaction,
    });
  });

  it("permite ajustar las rondas de un torneo Suizo abierto", async () => {
    const tournamentData = {
      name: "Suizo actualizado",
      modality: "swiss",
      maxParticipants: 16,
      swissRounds: 5,
      isTeamTournament: true,
      minTeamMembers: 2,
      maxTeamMembers: 5,
    };
    const updatedTournament = { id: 101, ...tournamentData, status: "open" };
    const tournament = {
      status: "open",
      modality: "swiss",
      maxParticipants: 16,
      swissRounds: 4,
      isTeamTournament: true,
      minTeamMembers: 2,
      maxTeamMembers: 5,
      update: vi.fn().mockResolvedValue(updatedTournament),
    };
    Tournament.findByPk.mockResolvedValue(tournament);

    await expect(updateTournament(101, tournamentData)).resolves.toEqual({
      outcome: "updated",
      tournament: updatedTournament,
    });
    expect(tournament.update).toHaveBeenCalledWith(tournamentData, {
      transaction,
    });
  });

  it("bloquea cambios de rondas Suizas cuando el torneo ya comenzo", async () => {
    const tournamentData = {
      modality: "swiss",
      maxParticipants: 16,
      swissRounds: 5,
      isTeamTournament: true,
      minTeamMembers: 2,
      maxTeamMembers: 5,
    };
    const tournament = {
      status: "in_progress",
      modality: "swiss",
      maxParticipants: 16,
      swissRounds: 4,
      isTeamTournament: true,
      minTeamMembers: 2,
      maxTeamMembers: 5,
      update: vi.fn(),
    };
    Tournament.findByPk.mockResolvedValue(tournament);

    await expect(updateTournament(101, tournamentData)).resolves.toEqual({
      outcome: "participation_locked",
    });
    expect(tournament.update).not.toHaveBeenCalled();
  });

  it("actualiza una transicion de estado permitida", async () => {
    const updatedTournament = { id: 101, status: "open" };
    const tournament = {
      status: "draft",
      update: vi.fn().mockResolvedValue(updatedTournament),
    };
    Tournament.findByPk.mockResolvedValue(tournament);

    await expect(updateTournamentStatus(101, "open")).resolves.toEqual({
      outcome: "updated",
      tournament: updatedTournament,
    });
    expect(tournament.update).toHaveBeenCalledWith(
      { status: "open" },
      { transaction },
    );
  });

  it("permite cancelar un torneo que no finalizo", async () => {
    const cancelledTournament = {
      id: 101,
      status: "cancelled",
    };
    const tournament = {
      status: "in_progress",
      update: vi.fn().mockResolvedValue(cancelledTournament),
    };
    Tournament.findByPk.mockResolvedValue(tournament);

    await expect(updateTournamentStatus(101, "cancelled")).resolves.toEqual({
      outcome: "updated",
      tournament: cancelledTournament,
    });
  });

  it("rechaza una transicion de estado no permitida", async () => {
    const tournament = {
      status: "finished",
      update: vi.fn(),
    };
    Tournament.findByPk.mockResolvedValue(tournament);

    await expect(updateTournamentStatus(101, "cancelled")).resolves.toEqual({
      outcome: "invalid_transition",
    });
    expect(tournament.update).not.toHaveBeenCalled();
  });

  it("devuelve el torneo sin reescribir el mismo estado", async () => {
    const tournament = {
      status: "cancelled",
      update: vi.fn(),
    };
    Tournament.findByPk.mockResolvedValue(tournament);

    await expect(updateTournamentStatus(101, "cancelled")).resolves.toEqual({
      outcome: "updated",
      tournament,
    });
    expect(tournament.update).not.toHaveBeenCalled();
  });

  it("informa cuando el torneo no existe al cambiar su estado", async () => {
    Tournament.findByPk.mockResolvedValue(null);

    await expect(updateTournamentStatus(101, "open")).resolves.toEqual({
      outcome: "not_found",
    });
  });

  it("elimina un torneo en estado draft", async () => {
    const tournament = {
      status: "draft",
      destroy: vi.fn().mockResolvedValue(undefined),
    };
    Tournament.findByPk.mockResolvedValue(tournament);

    await expect(deleteTournament(101)).resolves.toEqual({
      outcome: "deleted",
    });
    expect(Tournament.findByPk).toHaveBeenCalledWith(101, { transaction, lock });
    expect(tournament.destroy).toHaveBeenCalledExactlyOnceWith({ transaction });
  });

  it("no elimina un torneo que ya no esta en draft", async () => {
    const tournament = {
      status: "open",
      destroy: vi.fn(),
    };
    Tournament.findByPk.mockResolvedValue(tournament);

    await expect(deleteTournament(101)).resolves.toEqual({
      outcome: "not_deletable",
    });
    expect(tournament.destroy).not.toHaveBeenCalled();
  });

  it("informa cuando el torneo no existe al eliminarlo", async () => {
    Tournament.findByPk.mockResolvedValue(null);

    await expect(deleteTournament(101)).resolves.toEqual({
      outcome: "not_found",
    });
  });
});
