import { Op } from "sequelize";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import app from "../app.js";
import Team from "../models/Team.js";
import Tournament from "../models/Tournament.js";
import Role from "../models/role.js";
import { useAuthenticatedRequests } from "./authenticated-request.js";

const authenticatedRequest = useAuthenticatedRequests(app);

describe("Exportación de listados", () => {
  it("exporta todos los torneos públicos con los filtros y orden del listado", async () => {
    const tournaments = vi.spyOn(Tournament, "findAll").mockResolvedValue([
      { id: 3, name: 'Copa, "Sur"', modality: "league", status: "open" },
      { id: 7, name: "=2+2", modality: "league", status: "open" },
    ]);
    const response = await request(app).get(
      "/api/tournaments/export?format=csv&search=copa&status=open&modality=league&sortBy=name&order=asc&page=2&limit=1",
    );

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toMatch(/^text\/csv/);
    expect(response.headers["content-disposition"]).toContain("torneos.csv");
    expect(response.headers["cache-control"]).toBe("private, no-store");
    expect(response.text).toContain('"Copa, ""Sur"""');
    expect(response.text).toContain('"\'=2+2"');
    const options = tournaments.mock.calls[0][0];
    expect(options.where).toEqual({
      [Op.or]: [
        { name: { [Op.iLike]: "%copa%" } },
        { description: { [Op.iLike]: "%copa%" } },
      ],
      status: { [Op.in]: ["open"] },
      modality: "league",
    });
    expect(options.order).toEqual([
      ["name", "ASC"],
      ["id", "ASC"],
    ]);
    expect(options).not.toHaveProperty("limit");
    expect(options).not.toHaveProperty("offset");
  });

  it("limita Mis torneos a la cuenta y protege el historial administrativo", async () => {
    const tournaments = vi.spyOn(Tournament, "findAll").mockResolvedValue([]);
    const url = "/api/tournaments/mine/export?format=csv";
    expect((await request(app).get(url)).status).toBe(401);
    expect((await authenticatedRequest().get(url)).status).toBe(200);
    expect(tournaments.mock.calls[0][0].where).toEqual({
      organizerAccountId: 1,
    });

    const archived = "/api/tournaments/archived/export?format=csv";
    expect((await authenticatedRequest().get(archived)).status).toBe(403);
    expect(tournaments).toHaveBeenCalledOnce();
    Role.findByPk.mockResolvedValue({ nombre: "administrador" });
    const archivedFind = vi.fn().mockResolvedValue([]);
    vi.spyOn(Tournament, "unscoped").mockReturnValue({ findAll: archivedFind });
    expect((await authenticatedRequest().get(archived)).status).toBe(200);
    expect(archivedFind.mock.calls[0][0].where).toEqual({ isArchived: true });
  });

  it("genera un PDF multipágina con los equipos de la búsqueda", async () => {
    const teams = vi.spyOn(Team, "findAll").mockResolvedValue(
      Array.from({ length: 31 }, (_, index) => ({
        id: index + 1,
        name: `Halcones ${index + 1}`,
        description: "Equipo de prueba",
        captainAccountId: null,
      })),
    );
    const response = await request(app)
      .get("/api/teams/export?format=pdf&search=halcones")
      .buffer(true)
      .parse((stream, callback) => {
        const chunks = [];
        stream.on("data", (chunk) => chunks.push(chunk));
        stream.on("end", () => callback(null, Buffer.concat(chunks)));
      });

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toBe("application/pdf");
    expect(response.headers["content-disposition"]).toContain("equipos.pdf");
    expect(response.body.toString("latin1")).toMatch(/^%PDF/);
    expect(
      response.body.toString("latin1").match(/\/Type \/Page\b/g),
    ).toHaveLength(2);
    expect(teams.mock.calls[0][0].where).toEqual({
      [Op.or]: [
        { name: { [Op.iLike]: "%halcones%" } },
        { description: { [Op.iLike]: "%halcones%" } },
      ],
    });
  });

  it("responde 400 si el formato no está admitido", async () => {
    const teams = vi.spyOn(Team, "findAll").mockResolvedValue([]);
    const response = await request(app).get("/api/teams/export?format=xlsx");
    expect(response.status).toBe(400);
    expect(response.body.errors[0].field).toBe("format");
    expect(teams).not.toHaveBeenCalled();
  });
});
