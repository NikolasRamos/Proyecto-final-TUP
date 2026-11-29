import { type FormEvent, useState } from "react";

import {
  DEFAULT_FREE_FOR_ALL_WIN_METHOD,
  FREE_FOR_ALL_WIN_METHOD_LABELS,
  freeForAllEntrantIds,
  freeForAllLeaders,
  freeForAllWinner,
  type FreeForAllDecision,
  type FreeForAllWinMethod,
} from "../../../shared/free-for-all.ts";
import {
  MAX_MATCH_SCORE,
  MAX_TIE_BREAK_REASON_LENGTH,
} from "../../../shared/scored-match.ts";
import { ApiError } from "../api/client";
import type { TournamentInitialDraw } from "../api/matches.api";
import MatchActionDialog from "./MatchActionDialog";
import TournamentFinishAction from "./TournamentFinishAction";

export interface FreeForAllActions {
  save: (decision: FreeForAllDecision) => Promise<void>;
  finish: () => Promise<void>;
  refresh: () => void;
}

type PendingAction = "scores" | "undo_elimination" | number;

export default function FreeForAllBoard({
  draw,
  method = DEFAULT_FREE_FOR_ALL_WIN_METHOD,
  finished,
  actions,
}: {
  draw: TournamentInitialDraw;
  method?: FreeForAllWinMethod;
  finished: boolean;
  actions?: FreeForAllActions;
}) {
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [scoreFields, setScoreFields] = useState<Record<number, string>>({});
  const [error, setError] = useState<{
    message: string;
    refresh: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const teamTournament = "teams" in draw;
  const available = teamTournament ? draw.teams : draw.participants;
  const names = new Map(available.map(({ id, name }) => [id, name]));
  const entrants = freeForAllEntrantIds(draw.sections);
  const nameOf = (id: number) => names.get(id) ?? `Inscripción #${id}`;
  const result = draw.freeForAllResult;
  const champion = freeForAllWinner(draw.sections, result);
  const eliminated =
    result?.method === "elimination" ? result.eliminatedIds : [];
  const previousScores = result?.method === "points" ? result : undefined;
  const points = new Map(
    previousScores?.scores.map(({ entrantId, points }) => [entrantId, points]),
  );
  const lastEliminated = eliminated.at(-1);
  const byPoints = method === "points";
  const displayOrder = byPoints
    ? [...entrants].sort(
        (a, b) =>
          (points.get(b) ?? 0) - (points.get(a) ?? 0) ||
          Number(b === champion) - Number(a === champion),
      )
    : [
        ...entrants.filter((id) => !eliminated.includes(id)),
        ...[...eliminated].reverse(),
      ];
  const enteredScores = entrants.map((entrantId) => ({
    entrantId,
    points: scoreFields[entrantId] ? Number(scoreFields[entrantId]) : NaN,
  }));
  const allScoresValid = enteredScores.every(
    ({ points }) =>
      Number.isInteger(points) && points >= 0 && points <= MAX_MATCH_SCORE,
  );
  const leaders =
    pending === "scores" && allScoresValid
      ? freeForAllLeaders(enteredScores)
      : [];
  const tied = leaders.length > 1;

  function open(action: PendingAction) {
    if (action === "scores") {
      setScoreFields(
        Object.fromEntries(
          Array.from(points, ([id, points]) => [id, String(points)]),
        ),
      );
    }
    setError(null);
    setPending(action);
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending === null || !actions || busy) return;
    const expectedRevision = result?.revision ?? 0;
    let decision: FreeForAllDecision;
    if (pending === "scores") {
      if (!allScoresValid) return;
      const fields = new FormData(event.currentTarget);
      const winnerId = Number(fields.get("winner"));
      const reason = String(fields.get("reason") ?? "").trim();
      if (
        tied &&
        (!reason || !leaders.some(({ entrantId }) => entrantId === winnerId))
      ) {
        setError({
          message:
            "Elegí el ganador entre los empatados y explicá la decisión.",
          refresh: false,
        });
        return;
      }
      decision = {
        kind: "scores",
        expectedRevision,
        scores: enteredScores,
        ...(tied ? { tieBreak: { winnerId, reason } } : {}),
      };
    } else if (pending === "undo_elimination") {
      decision = { kind: pending, expectedRevision };
    } else {
      decision = { kind: "eliminate", entrantId: pending, expectedRevision };
    }
    setBusy(true);
    setError(null);
    try {
      await actions.save(decision);
      setPending(null);
    } catch (cause) {
      setError({
        message:
          cause instanceof ApiError
            ? cause.message
            : "No se pudo guardar el resultado. Volvé a intentar.",
        refresh: cause instanceof ApiError && cause.status === 409,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="match-free-for-all">
      <div className="match-panel match-ffa-intro">
        <h3>Partida única</h3>
        <p>{FREE_FOR_ALL_WIN_METHOD_LABELS[method]}</p>
        {finished && <p role="status">Torneo finalizado.</p>}
        {champion !== null && (
          <p className="match-champion">
            Ganador del torneo <strong>{nameOf(champion)}</strong>
          </p>
        )}
        {result?.method === "points" && result.tieBreakReason && (
          <p className="match-note">Desempate · {result.tieBreakReason}</p>
        )}
        {actions && (
          <div className="match-fixture-actions">
            {byPoints && entrants.length > 0 && (
              <button
                className="secondary-button"
                type="button"
                onClick={() => open("scores")}
              >
                {result ? "Editar puntajes" : "Cargar puntajes"}
              </button>
            )}
            {!byPoints && eliminated.length > 0 && (
              <button
                className="secondary-button"
                type="button"
                onClick={() => open("undo_elimination")}
              >
                Deshacer última eliminación
              </button>
            )}
          </div>
        )}
        {actions && champion !== null && (
          <TournamentFinishAction
            onFinish={actions.finish}
            onRefresh={actions.refresh}
          />
        )}
      </div>
      <div className="match-table-wrap league-table-wrap">
        <table className="match-table">
          <caption>
            {teamTournament ? "Equipos en partida" : "Participantes en partida"}
          </caption>
          <thead>
            <tr>
              <th scope="col">{teamTournament ? "Equipo" : "Participante"}</th>
              <th scope="col">{byPoints ? "Puntos" : "Estado"}</th>
              {!byPoints && actions && champion === null && (
                <th scope="col">Acción</th>
              )}
            </tr>
          </thead>
          <tbody>
            {displayOrder.map((id) => (
              <tr key={id}>
                <th scope="row">{nameOf(id)}</th>
                <td>
                  {byPoints
                    ? (points.get(id) ?? "—")
                    : id === champion
                      ? "Ganador"
                      : eliminated.includes(id)
                        ? "Eliminado"
                        : "En juego"}
                </td>
                {!byPoints && actions && champion === null && (
                  <td>
                    {!eliminated.includes(id) && (
                      <button
                        className="inline-action"
                        type="button"
                        aria-label={`Eliminar a ${nameOf(id)} de la partida`}
                        onClick={() => open(id)}
                      >
                        Eliminar
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {actions && pending !== null && (
        <MatchActionDialog
          title={
            pending === "scores"
              ? "Confirmar puntajes"
              : pending === "undo_elimination"
                ? "¿Deshacer la última eliminación?"
                : `¿Eliminar a ${nameOf(pending)} de la partida?`
          }
          description={
            pending === "scores"
              ? "Gana quien obtiene más puntos. Podés corregir los puntajes hasta finalizar el torneo."
              : pending === "undo_elimination"
                ? `${lastEliminated === undefined ? "La inscripción" : nameOf(lastEliminated)} vuelve a estar en juego.`
                : "El último que quede en juego será el ganador."
          }
          onCancel={() => {
            if (!busy) setPending(null);
          }}
        >
          <form onSubmit={(event) => void confirm(event)}>
            {pending === "scores" && (
              <>
                <div className="match-score-fields">
                  {entrants.map((id) => (
                    <label key={id}>
                      {nameOf(id)}
                      <input
                        type="number"
                        min={0}
                        max={MAX_MATCH_SCORE}
                        step={1}
                        required
                        disabled={busy}
                        value={scoreFields[id] ?? ""}
                        onChange={(event) => {
                          const value = event.target.value;
                          setScoreFields((current) => ({
                            ...current,
                            [id]: value,
                          }));
                        }}
                      />
                    </label>
                  ))}
                </div>
                {tied && (
                  <div className="match-tie-break-fields">
                    <label>
                      Ganador del desempate
                      <select
                        name="winner"
                        defaultValue={
                          previousScores?.tieBreakReason
                            ? previousScores.winnerId
                            : ""
                        }
                        required
                        disabled={busy}
                      >
                        <option value="" disabled>
                          Elegí a un ganador
                        </option>
                        {leaders.map(({ entrantId }) => (
                          <option key={entrantId} value={entrantId}>
                            {nameOf(entrantId)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Motivo del desempate
                      <textarea
                        name="reason"
                        maxLength={MAX_TIE_BREAK_REASON_LENGTH}
                        required
                        disabled={busy}
                        defaultValue={previousScores?.tieBreakReason}
                      />
                    </label>
                  </div>
                )}
              </>
            )}
            {error && (
              <p className="feedback-message feedback-error" role="alert">
                {error.message}
              </p>
            )}
            <div className="match-result-actions">
              <button
                className="secondary-button"
                type="button"
                disabled={busy}
                onClick={() => setPending(null)}
              >
                Cancelar
              </button>
              {error?.refresh ? (
                <button
                  className="primary-button"
                  type="button"
                  onClick={() => {
                    setPending(null);
                    actions.refresh();
                  }}
                >
                  Recargar tablero
                </button>
              ) : (
                <button
                  className="primary-button"
                  type="submit"
                  disabled={busy}
                >
                  {busy
                    ? "Guardando…"
                    : pending === "scores"
                      ? "Guardar puntajes"
                      : pending === "undo_elimination"
                        ? "Confirmar corrección"
                        : "Confirmar eliminación"}
                </button>
              )}
            </div>
          </form>
        </MatchActionDialog>
      )}
    </section>
  );
}
