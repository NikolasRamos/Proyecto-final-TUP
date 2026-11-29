import { useEffect, useState } from "react";
import { Link } from "react-router";

import { ApiError } from "../api/client";
import {
  getTournamentInitialDraw,
  type TournamentInitialDraw,
} from "../api/matches.api";
import {
  TOURNAMENT_MODALITY_LABELS,
  type Tournament,
} from "../types/tournament";
import TournamentMatchBoard from "./TournamentMatchBoard";

type DrawState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; draw: TournamentInitialDraw | null };

function InitialDrawView({
  tournament,
  token,
}: {
  tournament: Tournament;
  token?: string;
}) {
  const { id } = tournament;
  const [state, setState] = useState<DrawState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void getTournamentInitialDraw(id, token, controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted)
          setState({ status: "success", draw: data });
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

  if (!state.draw) return <p>Este torneo no tiene un sorteo guardado.</p>;

  return (
    <div className="match-visual">
      <TournamentMatchBoard draw={state.draw} settings={tournament} />
    </div>
  );
}

export default function TournamentMatchesLive({
  tournament,
  token,
  showBoardLink = false,
}: {
  tournament: Tournament;
  token?: string;
  showBoardLink?: boolean;
}) {
  const { id, modality, status } = tournament;
  const hasStarted = status !== "draft" && status !== "open";
  return (
    <section
      className="detail-card registrations-card match-board"
      aria-label="Partidas"
    >
      <div className="match-heading">
        <div>
          <h2>Partidas</h2>
          {!showBoardLink && (
            <span className="match-tag match-tag-accent">
              {TOURNAMENT_MODALITY_LABELS[modality]}
            </span>
          )}
        </div>
        {showBoardLink && (
          <Link className="secondary-button" to={`/tournaments/${id}/matches`}>
            Ver tablero de partidas
          </Link>
        )}
      </div>
      {hasStarted ? (
        <InitialDrawView key={id} tournament={tournament} token={token} />
      ) : (
        <p>El sorteo se realiza al iniciar el torneo.</p>
      )}
    </section>
  );
}
