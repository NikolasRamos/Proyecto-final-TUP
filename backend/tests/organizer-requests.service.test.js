import { beforeEach, describe, expect, it, vi } from "vitest";

import database from "../config/database.js";
import OrganizerRequest from "../models/OrganizerRequest.js";
import Role from "../models/role.js";
import User from "../models/user.js";
import {
  createOrganizerRequest,
  decideOrganizerRequest,
  listOrganizerRequests,
} from "../services/organizer-requests.service.js";

const { transaction } = vi.hoisted(() => ({
  transaction: {
    LOCK: { SHARE: "SHARE", UPDATE: "UPDATE" },
  },
}));

vi.mock("../config/database.js", () => ({
  default: {
    transaction: vi.fn(async (callback) => callback(transaction)),
    query: vi.fn(),
  },
}));

vi.mock("../models/OrganizerRequest.js", () => ({
  default: { findOne: vi.fn(), findByPk: vi.fn(), create: vi.fn() },
}));

vi.mock("../models/role.js", () => ({
  default: { findByPk: vi.fn(), findOne: vi.fn() },
}));

vi.mock("../models/user.js", () => ({
  default: { findByPk: vi.fn(), update: vi.fn() },
}));

describe("organizer requests service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("crea una solicitud para un participante", async () => {
    const created = { id: 1, userId: 6, message: "Quiero organizar" };
    User.findByPk.mockResolvedValue({ idUsuario: 6, idRol: 30 });
    Role.findByPk.mockResolvedValue({ nombre: "participante" });
    OrganizerRequest.findOne.mockResolvedValue(null);
    OrganizerRequest.create.mockResolvedValue(created);

    const result = await createOrganizerRequest(6, "Quiero organizar");

    expect(result).toEqual({ outcome: "created", request: created });
    expect(OrganizerRequest.create).toHaveBeenCalledWith(
      { userId: 6, message: "Quiero organizar" },
      { transaction },
    );
  });

  it("no acepta dos solicitudes pendientes del mismo usuario", async () => {
    User.findByPk.mockResolvedValue({ idUsuario: 6, idRol: 30 });
    Role.findByPk.mockResolvedValue({ nombre: "participante" });
    OrganizerRequest.findOne.mockResolvedValue({ id: 1 });

    await expect(createOrganizerRequest(6, "Otra vez")).resolves.toEqual({
      outcome: "already_pending",
    });
    expect(OrganizerRequest.create).not.toHaveBeenCalled();
  });

  it("no permite solicitar el rol a quien ya es organizador", async () => {
    User.findByPk.mockResolvedValue({ idUsuario: 6, idRol: 20 });
    Role.findByPk.mockResolvedValue({ nombre: "organizador" });

    await expect(createOrganizerRequest(6, "Quiero organizar")).resolves.toEqual({
      outcome: "already_organizer",
    });
    expect(OrganizerRequest.findOne).not.toHaveBeenCalled();
  });

  it("al aprobar cambia el rol del usuario a organizador", async () => {
    const request = {
      userId: 6,
      status: "pending",
      update: vi.fn().mockResolvedValue({ id: 1, status: "accepted" }),
    };
    OrganizerRequest.findByPk.mockResolvedValue(request);
    User.findByPk.mockResolvedValue({ idUsuario: 6, idRol: 30 });
    Role.findOne.mockResolvedValue({ idRol: 20, nombre: "organizador" });
    User.update.mockResolvedValue([1]);

    const result = await decideOrganizerRequest(1, 9, "accepted");

    expect(result.outcome).toBe("decided");
    expect(User.update).toHaveBeenCalledWith(
      { idRol: 20 },
      { where: { idUsuario: 6 }, transaction },
    );
    expect(request.update).toHaveBeenCalledWith(
      {
        status: "accepted",
        reviewedBy: 9,
        reviewedAt: expect.any(Date),
      },
      { transaction },
    );
  });

  it("no aprueba dos veces la misma solicitud", async () => {
    OrganizerRequest.findByPk.mockResolvedValue({
      userId: 6,
      status: "accepted",
      update: vi.fn(),
    });

    await expect(decideOrganizerRequest(1, 9, "accepted")).resolves.toEqual({
      outcome: "already_decided",
    });
    expect(User.update).not.toHaveBeenCalled();
  });

  it("lista las solicitudes con el mensaje y la paginación", async () => {
    database.query
      .mockResolvedValueOnce([
        {
          id: 1,
          userName: "Niko",
          message: "Tengo experiencia",
          status: "pending",
        },
      ])
      .mockResolvedValueOnce([{ total: 2 }]);

    const result = await listOrganizerRequests({
      status: "pending",
      page: 1,
      limit: 5,
    });

    expect(result.data[0].message).toBe("Tengo experiencia");
    expect(result.pagination).toEqual({
      page: 1,
      limit: 5,
      total: 2,
      totalPages: 1,
    });
    const [sql, options] = database.query.mock.calls[0];
    expect(sql).toContain('u.nombre AS "userName"');
    expect(sql).toContain("r.message");
    expect(options.bind).toEqual({ status: "pending", limit: 5, offset: 0 });
  });
});
