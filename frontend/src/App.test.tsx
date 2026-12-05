// @vitest-environment jsdom

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import App from "./App";
import { getTeam, listTeams } from "./api/teams.api";
import { getTournamentOccupancy } from "./api/tournament-occupancy.api";
import { getTournament, listTournaments } from "./api/tournaments.api";

vi.mock("./api/tournaments.api", () => ({
  createTournament: vi.fn(),
  deleteTournament: vi.fn(),
  downloadTournamentReport: vi.fn(),
  getTournament: vi.fn(),
  listTournaments: vi.fn(),
  updateTournament: vi.fn(),
  updateTournamentStatus: vi.fn(),
}));

vi.mock("./api/teams.api", () => ({
  createTeam: vi.fn(),
  deleteTeam: vi.fn(),
  getTeam: vi.fn(),
  listTeamMembers: vi.fn(),
  listTeams: vi.fn(),
  updateTeam: vi.fn(),
}));

vi.mock("./api/tournament-occupancy.api", () => ({
  getTournamentOccupancy: vi.fn(),
}));

const tournament = {
  id: 101,
  name: "Torneo Apertura",
  description: "Competencia de prueba",
  modality: "league" as const,
  maxParticipants: 16,
  isTeamTournament: true,
  minTeamMembers: 2,
  maxTeamMembers: 5,
  registrationDeadline: "2026-11-01",
  startDate: "2026-11-05",
  endDate: "2026-12-10",
  status: "open" as const,
  organizerId: 1,
  createdAt: "2026-10-13T12:00:00.000Z",
  updatedAt: "2026-10-13T12:00:00.000Z",
};

const team = {
  id: 201,
  name: "Los Halcones",
  description: "Equipo de prueba",
  captainId: 1,
  createdAt: "2026-10-13T12:00:00.000Z",
  updatedAt: "2026-10-13T12:00:00.000Z",
};

describe("App", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getTournamentOccupancy).mockResolvedValue({
      data: [],
      hasMore: false,
    });
    vi.mocked(listTournaments).mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 5, total: 0, totalPages: 0 },
    });
    vi.mocked(listTeams).mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 5, total: 0, totalPages: 0 },
    });
  });

  it("presenta búsquedas públicas en la portada del invitado", async () => {
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("link", { name: "TorneX, inicio" }),
    ).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Ver todos" })).toHaveAttribute(
      "href",
      "/tournaments",
    );
    expect(screen.getByRole("link", { name: "Ver equipos" })).toHaveAttribute(
      "href",
      "/teams",
    );
    expect(
      screen.queryByRole("link", { name: /Crear (torneo|equipo)/ }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByText(
        "Estás viendo una vista de ejemplo con torneos ficticios.",
      ),
    ).toBeInTheDocument();
  });

  it.each(["/tournaments/new", "/teams/new"])(
    "pide iniciar sesión al abrir %s como invitado",
    async (path) => {
      render(
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>,
      );

      expect(
        await screen.findByRole("heading", { name: "Iniciar sesión" }),
      ).toBeInTheDocument();
    },
  );

  it.each([
    ["/tournaments/101", tournament.name],
    ["/teams/201", team.name],
  ])(
    "muestra el detalle de %s sin acciones de gestión",
    async (path, heading) => {
      vi.mocked(getTournament).mockResolvedValue({ data: tournament });
      vi.mocked(getTeam).mockResolvedValue({ data: team });
      render(
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>,
      );

      expect(
        await screen.findByRole("heading", { name: heading }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", {
          name: /Editar|Eliminar|Exportar reporte|Inscribir equipo/,
        }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("heading", { name: "Equipos inscritos" }),
      ).not.toBeInTheDocument();
    },
  );

  it("muestra indicadores accesibles mientras carga los torneos", () => {
    vi.mocked(listTournaments).mockReturnValue(new Promise(() => undefined));

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    expect(
      within(
        screen.getByRole("region", { name: "Torneos en curso" }),
      ).getByRole("status"),
    ).toHaveTextContent("Cargando torneos…");
    expect(screen.getByLabelText("Cargando torneos")).toBeInTheDocument();
  });

  it("muestra la ocupación de equipos y jugadores y permite consultar más torneos", async () => {
    vi.mocked(getTournamentOccupancy)
      .mockResolvedValueOnce({
        data: [
          {
            id: 31,
            name: "Copa de equipos",
            isTeamTournament: true,
            maxParticipants: 8,
            registrationCount: 6,
          },
          {
            id: 32,
            name: "Copa individual",
            isTeamTournament: false,
            maxParticipants: 4,
            registrationCount: 4,
          },
        ],
        hasMore: true,
      })
      .mockResolvedValueOnce({
        data: [
          {
            id: 33,
            name: "Torneo de mañana",
            isTeamTournament: false,
            maxParticipants: 4,
            registrationCount: 0,
          },
        ],
        hasMore: false,
      });
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );
    const chart = within(
      screen.getByRole("region", { name: "Ocupación de inscripciones" }),
    );
    expect(
      await chart.findByRole("meter", { name: "Copa de equipos" }),
    ).toHaveAttribute("aria-valuetext", "75 %, 6 de 8 equipos");
    expect(
      chart.getByRole("meter", { name: "Copa individual" }),
    ).toHaveAttribute("aria-valuetext", "100 %, 4 de 4 jugadores");
    expect(
      chart.getByRole("link", { name: "Copa individual" }),
    ).toHaveAttribute("href", "/tournaments/32");

    await userEvent.click(chart.getByRole("button", { name: "Siguiente" }));
    expect(
      await chart.findByRole("meter", { name: "Torneo de mañana" }),
    ).toHaveAttribute("aria-valuetext", "0 %, 0 de 4 jugadores");
    expect(chart.getByRole("button", { name: "Siguiente" })).toBeDisabled();
  });

  it("destaca el torneo en curso y muestra los torneos reales sin repetir tarjetas en el listado", async () => {
    const liveTournament = {
      ...tournament,
      id: 102,
      name: "Copa en curso",
      status: "in_progress" as const,
    };
    vi.mocked(listTournaments).mockImplementation(async (filters) => ({
      data:
        filters?.status === "in_progress"
          ? [liveTournament]
          : [tournament, { ...liveTournament, status: "open" }],
      pagination: { page: 1, limit: 20, total: 2, totalPages: 1 },
    }));

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    const featured = within(
      screen.getByRole("region", { name: "Torneos en curso" }),
    );
    expect(
      await featured.findByRole("heading", { name: "Copa en curso" }),
    ).toBeInTheDocument();
    const list = within(screen.getByRole("region", { name: "Más torneos" }));
    expect(
      list.getByRole("link", { name: "Abrir el torneo Torneo Apertura" }),
    ).toHaveAttribute("href", "/tournaments/101");
    expect(
      list.getByRole("link", { name: "Abrir el torneo Copa en curso" }),
    ).toHaveAttribute("href", "/tournaments/102");
    expect(screen.queryByText(/torneos ficticios/)).not.toBeInTheDocument();
  });

  it("muestra los resultados disponibles si una consulta falla y permite reintentar", async () => {
    const user = userEvent.setup();
    const openPage = {
      data: [tournament],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    };
    vi.mocked(listTournaments)
      .mockRejectedValueOnce(new Error("El servidor no responde"))
      .mockResolvedValue(openPage);

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se pudieron cargar los torneos en curso.",
    );
    expect(
      screen.getByRole("link", { name: "Abrir el torneo Torneo Apertura" }),
    ).toHaveAttribute("href", "/tournaments/101");
    expect(screen.queryByText(/torneos ficticios/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(
      await screen.findByRole("link", {
        name: "Abrir el torneo Torneo Apertura",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("muestra un error cuando no se puede cargar ningún catálogo de torneos", async () => {
    vi.mocked(listTournaments).mockRejectedValue(
      new TypeError("Failed to fetch"),
    );
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se pudieron cargar los torneos.",
    );
    expect(
      screen.queryByText(/torneos ficticios|Failed to fetch/),
    ).not.toBeInTheDocument();
  });

  it("traduce los errores de conexión en el listado de equipos", async () => {
    vi.mocked(listTeams).mockRejectedValue(new TypeError("Failed to fetch"));

    render(
      <MemoryRouter initialEntries={["/teams"]}>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No pudimos conectarnos con el servidor.",
    );
    expect(screen.queryByText(/Failed to fetch/)).not.toBeInTheDocument();
  });
});
