import { useEffect, useState } from "react";

import { ApiError } from "../api/client";
import {
  getTournamentInitialDraw,
  type TournamentInitialDraw,
} from "../api/matches.api";
import type { TournamentStatus } from "../types/tournament";

type DrawState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; draw: TournamentInitialDraw | null };

function InitialDrawView({ id, token }: { id: number; token?: string }) {
  const [state, setState] = useState<DrawState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void getTournamentInitialDraw(id, token, controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) {
          setState({ status: "success", draw: data });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setState({
            status: "error",
            message:
              error instanceof ApiError
                ? error.message
                : "No se pudo cargar el sorteo.",
          });
        }
      });
    return () => controller.abort();
  }, [id, token, attempt]);

  if (state.status === "loading") return <p role="status">Cargando sorteo…</p>;
  if (state.status === "error") {
    return (
      <>
        <p className="feedback-message feedback-error" role="alert">
          {state.message}
        </p>
        <button
          className="secondary-button"
          type="button"
          onClick={() => {
            setState({ status: "loading" });
            setAttempt((current) => current + 1);
          }}
        >
          Reintentar
        </button>
      </>
    );
  }

  const { draw } = state;
  if (!draw) return <p>Este torneo no tiene un sorteo guardado.</p>;

  const entrants = "teams" in draw ? draw.teams : draw.participants;
  const namesById = new Map(entrants.map(({ id, name }) => [id, name]));

  return draw.sections.map(({ title, slots }) => (
    <div key={title}>
      <h3>{title}</h3>
      <ul className="member-list">
        {slots.map((slot) => {
          const { kind } = slot;
          const ids = "teamIds" in slot ? slot.teamIds : slot.participantIds;
          const names = ids.map(
            (id) => namesById.get(id) ?? `Inscripción #${id}`,
          );
          return (
            <li key={ids.join("-")}>
              {kind === "match" &&
                names.join(names.length === 2 ? " vs. " : " · ")}
              {kind === "bye" && (
                <>
                  {names[0]} ·{" "}
                  {draw.format === "single_elimination"
                    ? "Pasa de ronda"
                    : "Libre"}
                </>
              )}
              {kind === "group" && (
                <ul>
                  {ids.map((id, index) => (
                    <li key={id}>{names[index]}</li>
                  ))}
                </ul>
              )}
              {kind === "queue" && (
                <>
                  <strong>Orden de entrada</strong>
                  <ol>
                    {ids.map((id, index) => (
                      <li key={id}>{names[index]}</li>
                    ))}
                  </ol>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  ));
}

export default function TournamentMatchesLive({
  id,
  status,
  token,
}: {
  id: number;
  status: TournamentStatus;
  token?: string;
}) {
  const hasStarted = status !== "draft" && status !== "open";
  return (
    <section className="detail-card registrations-card" aria-label="Partidas">
      <div className="registrations-heading">
        <h2>Partidas</h2>
      </div>
      {hasStarted ? (
        <InitialDrawView key={id} id={id} token={token} />
      ) : (
        <p>El sorteo se realiza al iniciar el torneo.</p>
      )}
    </section>
  );
}
