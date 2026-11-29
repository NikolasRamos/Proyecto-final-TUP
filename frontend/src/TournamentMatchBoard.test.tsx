// @vitest-environment jsdom

import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import TournamentMatchBoard from "./components/TournamentMatchBoard";
import type { TournamentInitialDraw } from "./api/matches.api";

const teams = [
  { id: 1, name: "Halcones" },
  { id: 2, name: "Pumas" },
  { id: 3, name: "Cóndores" },
  { id: 4, name: "Lobos" },
];
const createdAt = "2026-11-29T11:00:00.000Z";

function teamDraw(
  format: TournamentInitialDraw["format"],
  sections: Extract<TournamentInitialDraw, { teams: unknown }>["sections"],
) {
  return { format, teams, sections, createdAt };
}

describe("tableros de partidas", () => {
  it("coloca el pase directo en la ronda siguiente de la llave", () => {
    const draw = teamDraw("single_elimination", [
      {
        title: "Primera ronda",
        slots: [
          { kind: "bye", teamIds: [1] },
          { kind: "match", teamIds: [2, 3] },
        ],
      },
    ]);
    render(<TournamentMatchBoard draw={draw} settings={{}} />);

    const firstRound = within(
      screen.getByRole("heading", { name: "Semifinales" }).closest("section")!,
    );
    expect(firstRound.getByText("Pasa de ronda")).toBeInTheDocument();
    const final = within(
      screen.getByRole("heading", { name: "Final" }).closest("section")!,
    );
    expect(final.getByText("Halcones")).toBeInTheDocument();
    expect(final.getByText(/Ganador.*cruce 2/)).toBeInTheDocument();
  });

  it("muestra los grupos sorteados y reserva los cupos de la llave para clasificados", () => {
    const draw = teamDraw("groups_playoff", [
      { title: "Grupo 1", slots: [{ kind: "group", teamIds: [1, 3] }] },
      { title: "Grupo 2", slots: [{ kind: "group", teamIds: [2, 4] }] },
    ]);
    render(<TournamentMatchBoard draw={draw} settings={{ playoffSpots: 4 }} />);

    const group = within(screen.getByRole("table", { name: "Grupo 1" }));
    expect(
      group.getAllByRole("rowheader").map((row) => row.textContent),
    ).toEqual(["Halcones", "Cóndores"]);
    const bracket = within(
      screen.getByRole("region", { name: "Llave eliminatoria" }),
    );
    expect(bracket.getAllByText("Por clasificar")).toHaveLength(4);
    expect(bracket.queryByText("Halcones")).not.toBeInTheDocument();
  });

  it("muestra los cruces iniciales del Suizo y deja las demás rondas pendientes", () => {
    const draw = teamDraw("swiss", [
      {
        title: "Ronda 1",
        slots: [
          { kind: "match", teamIds: [1, 3] },
          { kind: "match", teamIds: [2, 4] },
        ],
      },
    ]);
    render(<TournamentMatchBoard draw={draw} settings={{ swissRounds: 3 }} />);

    expect(screen.getByText("0–0 · Inicio")).toBeInTheDocument();
    expect(screen.getAllByText("vs.")).toHaveLength(2);
    expect(screen.getAllByText("Cruces por definir")).toHaveLength(2);
  });

  it("conserva el orden sorteado de desafiantes en Gauntlet", () => {
    const draw = teamDraw("gauntlet", [
      {
        title: "Primer duelo",
        slots: [
          { kind: "match", teamIds: [1, 3] },
          { kind: "queue", teamIds: [4, 2] },
        ],
      },
    ]);
    render(<TournamentMatchBoard draw={draw} settings={{}} />);

    const steps = within(
      screen.getByRole("list", { name: "Escalera de desafíos" }),
    ).getAllByRole("listitem");
    expect(steps[0]).toHaveTextContent(/Halcones.*Cóndores/);
    expect(steps[1]).toHaveTextContent(/Ganador del duelo anterior.*Lobos/);
    expect(steps[2]).toHaveTextContent(/Ganador del duelo anterior.*Pumas/);
  });
});
