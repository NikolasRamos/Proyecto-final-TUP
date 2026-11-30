// @vitest-environment jsdom

import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router";
import { afterEach, expect, it, vi } from "vitest";

import App from "./App";
import { exportTeams } from "./api/teams.api";
import { exportTournaments } from "./api/tournaments.api";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each([
  ["/tournaments", "Buscar torneos", "tournaments"],
  ["/teams", "Buscar equipos", "teams"],
])(
  "espera 300 ms en %s y vuelve a la primera página",
  async (path, label, endpoint) => {
    vi.useFakeTimers();
    const fetchMock = vi.fn<typeof fetch>(async () =>
      Response.json({
        data: [],
        pagination: { page: 1, limit: 10, total: 20, totalPages: 2 },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    await act(async () => {
      render(
        <MemoryRouter initialEntries={[`${path}?page=2`]}>
          <App />
        </MemoryRouter>,
      );
    });

    const input = screen.getByRole("searchbox", { name: label });
    const exportButton = screen.getByRole("button", { name: "Exportar CSV" });
    fireEvent.change(input, { target: { value: " Lo " } });
    expect(exportButton).toBeDisabled();
    await act(() => vi.advanceTimersByTimeAsync(200));
    fireEvent.change(input, { target: { value: " Los Halcones " } });
    await act(() => vi.advanceTimersByTimeAsync(299));
    expect(fetchMock).toHaveBeenCalledOnce();
    await act(() => vi.advanceTimersByTimeAsync(1));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const url = new URL(String(fetchMock.mock.calls[1][0]), "http://localhost");
    expect(url.pathname).toBe(`/api/${endpoint}`);
    expect(url.searchParams.get("search")).toBe("Los Halcones");
    expect(url.searchParams.get("page")).toBe("1");
    expect(exportButton).toBeEnabled();
  },
);

it("no vuelve a aplicar una búsqueda anterior al navegar hacia atrás", async () => {
  vi.useFakeTimers();
  const fetchMock = vi.fn<typeof fetch>(async () =>
    Response.json({
      data: [],
      pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
  function GoBack() {
    const navigate = useNavigate();
    return <button onClick={() => void navigate(-1)}>Atrás</button>;
  }
  await act(async () => {
    render(
      <MemoryRouter initialEntries={["/teams"]}>
        <App />
        <GoBack />
      </MemoryRouter>,
    );
  });
  const input = screen.getByRole("searchbox", { name: "Buscar equipos" });
  fireEvent.change(input, { target: { value: "Apertura" } });
  await act(async () => fireEvent.submit(screen.getByRole("search")));
  expect(input).toHaveValue("Apertura");
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Atrás" })),
  );
  expect(input).toHaveValue("");
  await act(() => vi.advanceTimersByTimeAsync(300));
  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(String(fetchMock.mock.calls[2][0])).not.toContain("search=");
});

it("envía los filtros de la exportación sin paginación y con el MIME correcto", async () => {
  const fetchMock = vi.fn<typeof fetch>(async () => new Response("archivo"));
  vi.stubGlobal("fetch", fetchMock);
  await exportTeams("Halcones", "pdf");
  await exportTournaments(
    {
      mine: true,
      search: "Copa Sur",
      status: "open",
      modality: "league",
      sortBy: "name",
      order: "asc",
    },
    "csv",
    "session-token",
  );

  expect(fetchMock).toHaveBeenNthCalledWith(
    1,
    expect.stringContaining("/api/teams/export?format=pdf&search=Halcones"),
    { headers: { Accept: "application/pdf" } },
  );
  expect(fetchMock).toHaveBeenNthCalledWith(
    2,
    expect.stringContaining(
      "/api/tournaments/mine/export?format=csv&search=Copa+Sur&status=open&modality=league&sortBy=name&order=asc",
    ),
    { headers: { Accept: "text/csv", Authorization: "Bearer session-token" } },
  );
});
