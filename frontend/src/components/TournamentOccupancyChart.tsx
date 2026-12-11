import { useEffect, useState } from "react";
import { Link } from "react-router";

import {
  getTournamentOccupancy,
  type TournamentOccupancy,
  type TournamentOccupancyPage,
} from "../api/tournament-occupancy.api";

type ChartState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "loaded"; result: TournamentOccupancyPage };

function OccupancyBar({ tournament }: { tournament: TournamentOccupancy }) {
  const { id, name, maxParticipants, registrationCount, isTeamTournament } =
    tournament;
  const unit = isTeamTournament ? "equipos" : "jugadores";
  const full = registrationCount >= maxParticipants;
  const percentage = full
    ? 100
    : Math.floor((registrationCount / maxParticipants) * 100);
  const quantities = `${registrationCount} de ${maxParticipants} ${unit}`;

  return (
    <li className="occupancy-row">
      <div className="occupancy-labels">
        <Link id={`occupancy-name-${id}`} to={`/tournaments/${id}`}>
          {name}
        </Link>
        <span className="occupancy-count">{quantities}</span>
        <strong className="occupancy-percent">{percentage} %</strong>
      </div>
      <meter
        className="occupancy-meter"
        min={0}
        max={100}
        value={percentage}
        aria-labelledby={`occupancy-name-${id}`}
        aria-valuetext={`${percentage} %, ${quantities}`}
      />
    </li>
  );
}

export default function TournamentOccupancyChart() {
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<ChartState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    void getTournamentOccupancy(page, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setState({ status: "loaded", result });
      },
      () => {
        if (!controller.signal.aborted) setState({ status: "error" });
      },
    );
    return () => controller.abort();
  }, [page, attempt]);

  function movePage(nextPage: number) {
    setState({ status: "loading" });
    setPage(nextPage);
  }

  return (
    <section className="occupancy-section" aria-labelledby="occupancy-title">
      <div className="more-heading occupancy-heading">
        <div>
          <span className="section-accent" aria-hidden="true" />
          <h2 id="occupancy-title">Ocupación de inscripciones</h2>
          <p>Torneos con inscripción abierta</p>
        </div>
        <Link className="all-tournaments-link" to="/tournaments?status=open">
          Ver torneos abiertos <span aria-hidden="true">→</span>
        </Link>
      </div>
      <div className="occupancy-panel" aria-busy={state.status === "loading"}>
        {state.status === "loading" && <p role="status">Cargando ocupación…</p>}
        {state.status === "error" && (
          <div className="occupancy-feedback">
            <p role="status">No se pudo cargar la ocupación.</p>
            <button
              className="secondary-button"
              type="button"
              onClick={() => {
                setState({ status: "loading" });
                setAttempt((value) => value + 1);
              }}
            >
              Reintentar ocupación
            </button>
          </div>
        )}
        {state.status === "loaded" &&
          (state.result.data.length > 0 ? (
            <ul className="occupancy-list" aria-label="Cupos por torneo">
              {state.result.data.map((entry) => (
                <OccupancyBar tournament={entry} key={entry.id} />
              ))}
            </ul>
          ) : (
            <p role="status">
              {page === 1
                ? "Por ahora no hay torneos con inscripción abierta."
                : "Ya no hay torneos en esta página."}
            </p>
          ))}
        {(page > 1 || (state.status === "loaded" && state.result.hasMore)) && (
          <nav
            className="pagination occupancy-pagination"
            aria-label="Páginas del gráfico de ocupación"
          >
            <button
              type="button"
              disabled={page === 1 || state.status === "loading"}
              onClick={() => movePage(page - 1)}
            >
              Anterior
            </button>
            <span aria-live="polite">Página {page}</span>
            <button
              type="button"
              disabled={state.status !== "loaded" || !state.result.hasMore}
              onClick={() => movePage(page + 1)}
            >
              Siguiente
            </button>
          </nav>
        )}
      </div>
    </section>
  );
}
