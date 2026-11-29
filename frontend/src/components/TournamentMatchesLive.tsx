import { useEffect, useState } from "react";
import { Link } from "react-router";

import { ApiError } from "../api/client";
import {
  getTournamentInitialDraw,
  type TournamentInitialDraw,
  updateKnockoutResult,
} from "../api/matches.api";
import { useAuthSession } from "../auth/auth-session";
import {
  TOURNAMENT_MODALITY_LABELS,
  type Tournament,
} from "../types/tournament";
import KnockoutResultDialog, {
  type KnockoutResultError,
} from "./KnockoutResultDialog";
import TournamentMatchBoard, {
  type KnockoutSelection,
} from "./TournamentMatchBoard";

type DrawState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; draw: TournamentInitialDraw | null };

function InitialDrawView({
  tournament,
  token,
  managerToken,
}: {
  tournament: Tournament;
  token?: string;
  managerToken?: string;
}) {
  const { id } = tournament;
  const [state, setState] = useState<DrawState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [selection, setSelection] = useState<KnockoutSelection | null>(null);
  const [saving, setSaving] = useState(false);
  const [resultError, setResultError] = useState<KnockoutResultError | null>(
    null,
  );
  const [notice, setNotice] = useState<string | null>(null);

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

  async function confirmResult() {
    if (!selection || !managerToken || saving) return;
    setSaving(true);
    setResultError(null);
    try {
      const { data } = await updateKnockoutResult(
        id,
        selection.decision,
        managerToken,
      );
      setState({ status: "success", draw: data });
      setNotice(
        selection.decision.winnerId === null
          ? "Resultado deshecho."
          : "Ganador guardado.",
      );
      setSelection(null);
    } catch (error) {
      setResultError({
        message:
          error instanceof ApiError
            ? error.message
            : "No se pudo guardar el resultado. Volvé a intentar.",
        refresh: error instanceof ApiError && error.status === 409,
      });
    } finally {
      setSaving(false);
    }
  }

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
    <>
      {notice && (
        <p className="feedback-message feedback-success" role="status">
          {notice}
        </p>
      )}
      <div className="match-visual">
        <TournamentMatchBoard
          draw={state.draw}
          settings={tournament}
          onDecision={
            managerToken
              ? (choice) => {
                  setResultError(null);
                  setNotice(null);
                  setSelection(choice);
                }
              : undefined
          }
        />
      </div>
      {selection && (
        <KnockoutResultDialog
          selection={selection}
          saving={saving}
          error={resultError}
          onCancel={() => setSelection(null)}
          onConfirm={() => void confirmResult()}
          onRefresh={() => {
            setSelection(null);
            setState({ status: "loading" });
            setAttempt((previous) => previous + 1);
          }}
        />
      )}
    </>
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
  const { session } = useAuthSession();
  const managerToken =
    status === "in_progress" &&
    modality === "single_elimination" &&
    session.status === "signedIn" &&
    (session.user.role === "administrador" ||
      (session.user.role === "organizador" &&
        session.user.idUsuario === tournament.organizerAccountId))
      ? session.token
      : undefined;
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
        <InitialDrawView
          key={id}
          tournament={tournament}
          token={token}
          managerToken={managerToken}
        />
      ) : (
        <p>El sorteo se realiza al iniciar el torneo.</p>
      )}
    </section>
  );
}
