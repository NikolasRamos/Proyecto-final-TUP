// @vitest-environment jsdom

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import App from "./App";
import {
  listRanking,
  type RankingCategory,
  type RankingEntry,
} from "./api/ranking.api";

vi.mock("./api/ranking.api", () => ({ listRanking: vi.fn() }));

const standings: Record<RankingCategory, RankingEntry[]> = {
  players: [{ id: 1, name: "Marina", rank: 1, titles: 3 }],
  "team-players": [
    { id: 2, name: "Julia", rank: 1, titles: 2 },
    { id: 3, name: "Luis", rank: 2, titles: 1 },
  ],
  teams: [{ id: 9, name: "Los Halcones", rank: 1, titles: 4 }],
};

function renderRanking(path = "/ranking") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe("Ranking", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(listRanking).mockImplementation(
      async (category, search, page) => {
        const data = standings[category].filter(({ name }) =>
          name.toLowerCase().includes(search.toLowerCase()),
        );
        return {
          data,
          pagination: {
            page,
            limit: 10,
            total: data.length,
            totalPages: Number(data.length > 0),
          },
        };
      },
    );
  });

  it("permite consultar los dos rankings y filtrar planteles campeones", async () => {
    renderRanking();
    const user = userEvent.setup();
    expect(
      within(
        screen.getByRole("navigation", { name: "Navegación principal" }),
      ).getByRole("link", { name: "Ranking" }),
    ).toHaveAttribute("href", "/ranking");
    expect(
      await screen.findByRole("rowheader", { name: "Marina" }),
    ).toBeInTheDocument();

    await user.selectOptions(
      screen.getByLabelText("Tipo de título"),
      "team-players",
    );
    expect(
      await screen.findByRole("rowheader", { name: "Julia" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Marina")).not.toBeInTheDocument();

    const search = screen.getByRole("searchbox", { name: "Buscar jugadores" });
    await user.type(search, "Luis");
    await waitFor(() =>
      expect(screen.queryByText("Julia")).not.toBeInTheDocument(),
    );
    expect(
      await screen.findByRole("row", { name: "2. Luis 1" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Julia")).not.toBeInTheDocument();
    expect(listRanking).toHaveBeenLastCalledWith(
      "team-players",
      "Luis",
      1,
      expect.any(AbortSignal),
    );

    await user.click(screen.getByRole("link", { name: "Equipos" }));
    expect(
      await screen.findByRole("link", { name: "Los Halcones" }),
    ).toHaveAttribute("href", "/teams/9");
    expect(
      screen.getByRole("searchbox", { name: "Buscar equipos" }),
    ).toHaveValue("");
    expect(screen.queryByLabelText("Tipo de título")).not.toBeInTheDocument();
  });

  it("permite reintentar si falla la consulta", async () => {
    vi.mocked(listRanking).mockRejectedValueOnce(new Error("Sin conexión"));
    renderRanking("/ranking?category=teams");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se pudo cargar el ranking.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(
      await screen.findByRole("link", { name: "Los Halcones" }),
    ).toBeInTheDocument();
  });
});
