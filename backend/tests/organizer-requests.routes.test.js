import jwt from "jsonwebtoken";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import app from "../app.js";
import Role from "../models/role.js";
import User from "../models/user.js";
import {
  createOrganizerRequest,
  decideOrganizerRequest,
  getMyOrganizerRequest,
  listOrganizerRequests,
} from "../services/organizer-requests.service.js";

vi.mock("../services/organizer-requests.service.js", () => ({
  createOrganizerRequest: vi.fn(),
  decideOrganizerRequest: vi.fn(),
  getMyOrganizerRequest: vi.fn(),
  listOrganizerRequests: vi.fn(),
}));

const secret = "clave-de-pruebas-para-sesiones";
const roles = {
  administrador: Role.build({ idRol: 10, nombre: "administrador" }),
  organizador: Role.build({ idRol: 20, nombre: "organizador" }),
  participante: Role.build({ idRol: 30, nombre: "participante" }),
};

function token(idUsuario, idRol = 30) {
  return jwt.sign({ idUsuario, idRol }, secret, { expiresIn: "1h" });
}

describe("rutas de solicitudes de organizador", () => {
  beforeEach(() => {
    vi.stubEnv("JWT_SECRET", secret);
    vi.spyOn(User, "findByPk").mockImplementation(async (id) => {
      const idRol = id === 1 ? 10 : id === 4 ? 20 : 30;
      return User.build({ idUsuario: id, idRol });
    });
    vi.spyOn(Role, "findByPk").mockImplementation(async (id) => {
      return Object.values(roles).find((role) => role.idRol === id) ?? null;
    });
    createOrganizerRequest.mockResolvedValue({
      outcome: "created",
      request: { id: 1 },
    });
    decideOrganizerRequest.mockResolvedValue({
      outcome: "decided",
      request: { id: 1 },
    });
    getMyOrganizerRequest.mockResolvedValue({ state: "pending" });
    listOrganizerRequests.mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("requiere una sesión para enviar la solicitud", async () => {
    const response = await request(app)
      .post("/api/organizer-requests")
      .send({ message: "Quiero organizar torneos" });

    expect(response.status).toBe(401);
    expect(createOrganizerRequest).not.toHaveBeenCalled();
  });

  it("permite a un participante enviar la solicitud con su mensaje", async () => {
    const response = await request(app)
      .post("/api/organizer-requests")
      .set("Authorization", `Bearer ${token(6)}`)
      .send({ message: "Tengo experiencia organizando" });

    expect(response.status).toBe(201);
    expect(createOrganizerRequest).toHaveBeenCalledWith(
      6,
      "Tengo experiencia organizando",
    );
  });

  it("rechaza un mensaje demasiado corto", async () => {
    const response = await request(app)
      .post("/api/organizer-requests")
      .set("Authorization", `Bearer ${token(6)}`)
      .send({ message: "corto" });

    expect(response.status).toBe(400);
    expect(createOrganizerRequest).not.toHaveBeenCalled();
  });

  it("devuelve el estado de la propia solicitud", async () => {
    const response = await request(app)
      .get("/api/organizer-requests/mine")
      .set("Authorization", `Bearer ${token(6)}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ state: "pending" });
    expect(getMyOrganizerRequest).toHaveBeenCalledWith(6);
  });

  it("solo un administrador puede listar las solicitudes", async () => {
    const denied = await request(app)
      .get("/api/organizer-requests")
      .set("Authorization", `Bearer ${token(6)}`);
    expect(denied.status).toBe(403);
    expect(listOrganizerRequests).not.toHaveBeenCalled();

    const allowed = await request(app)
      .get("/api/organizer-requests")
      .set("Authorization", `Bearer ${token(1, 10)}`);
    expect(allowed.status).toBe(200);
    expect(allowed.body.pagination.total).toBe(0);
  });

  it("solo un administrador puede aprobar una solicitud", async () => {
    const denied = await request(app)
      .patch("/api/organizer-requests/5")
      .set("Authorization", `Bearer ${token(6)}`)
      .send({ status: "accepted" });
    expect(denied.status).toBe(403);
    expect(decideOrganizerRequest).not.toHaveBeenCalled();

    const allowed = await request(app)
      .patch("/api/organizer-requests/5")
      .set("Authorization", `Bearer ${token(1, 10)}`)
      .send({ status: "accepted" });
    expect(allowed.status).toBe(200);
    expect(decideOrganizerRequest).toHaveBeenCalledWith(5, 1, "accepted");
  });

  it("rechaza una decisión inválida", async () => {
    const response = await request(app)
      .patch("/api/organizer-requests/5")
      .set("Authorization", `Bearer ${token(1, 10)}`)
      .send({ status: "quizas" });

    expect(response.status).toBe(400);
    expect(decideOrganizerRequest).not.toHaveBeenCalled();
  });
});
