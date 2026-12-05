import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";

import { ApiError } from "../api/client";
import { getTournament } from "../api/tournaments.api";
import {
  getCompetitionManagerToken,
  useAuthSession,
} from "../auth/auth-session";
import TournamentMatchesLive from "../components/TournamentMatchesLive";
import type { Tournament } from "../types/tournament";

type TournamentState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; tournament: Tournament };

function MatchesScreen({ id, token }: { id: number; token?: string }) {
  const [state, setState] = useState<TournamentState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void getTournament(id, token)
      .then(({ data }) => {
        if (active) setState({ status: "success", tournament: data });
      })
      .catch((error: unknown) => {
        if (active)
          setState({
            status: "error",
            message:
              error instanceof ApiError
                ? error.message
                : "No se pudo cargar el torneo.",
          });
      });
    return () => {
      active = false;
    };
  }, [id, token, attempt]);

  return (
    <>
      <Link
        className="back-link"
        to={state.status === "success" ? `/tournaments/${id}` : "/tournaments"}
      >
        ←{" "}
        {state.status === "success" ? "Volver al detalle" : "Volver a torneos"}
      </Link>
      {state.status === "loading" && <p role="status">Cargando torneo…</p>}
      {state.status === "error" && (
        <p className="feedback-message feedback-error" role="alert">
          {state.message}
        </p>
      )}
      {state.status === "success" && (
        <>
          <h1>{state.tournament.name}</h1>
          {state.tournament.isArchived ? (
            <p>El torneo está retirado. Podés restaurarlo desde el detalle.</p>
          ) : (
            <TournamentMatchesLive
              tournament={state.tournament}
              token={token}
              onTournamentUpdated={(tournament) =>
                setState({ status: "success", tournament })
              }
              onTournamentReload={() => {
                setState({ status: "loading" });
                setAttempt((current) => current + 1);
              }}
            />
          )}
        </>
      )}
    </>
  );
}

export default function TournamentMatchesPage() {
  const { id } = useParams();
  const { session } = useAuthSession();
  const tournamentId = Number(id);
  const hasValidId =
    Number.isInteger(tournamentId) &&
    tournamentId > 0 &&
    tournamentId <= 2_147_483_647;

  return (
    <main className="app-shell match-page">
      {!hasValidId ? (
        <>
          <Link className="back-link" to="/tournaments">
            ← Volver a torneos
          </Link>
          <p role="alert">El identificador del torneo no es válido.</p>
        </>
      ) : session.status === "checking" ? (
        <p role="status">Comprobando sesión…</p>
      ) : (
        <MatchesScreen
          key={tournamentId}
          id={tournamentId}
          token={getCompetitionManagerToken(session)}
        />
      )}
    </main>
  );
}
