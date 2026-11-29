import { type FormEvent, useState } from "react";

import {
  scoreWinner,
  MAX_MATCH_SCORE,
  MAX_TIE_BREAK_REASON_LENGTH,
  type ScoredMatchDecision,
  type MatchScore,
} from "../../../shared/scored-match.ts";
import MatchActionDialog from "./MatchActionDialog";

export interface ScoredMatchSelection {
  format: "single_elimination" | "swiss" | "gauntlet" | "groups_playoff";
  roundIndex: number;
  matchIndex: number;
  entrantIds: [number, number];
  entrantNames: [string, string];
  winnerId: number | null;
  clearsFinalTieBreaks?: boolean;
  matchLabel: string;
}

export interface ScoredMatchError {
  message: string;
  refresh: boolean;
}

export default function ScoredMatchDialog({
  selection,
  saving,
  error,
  onCancel,
  onConfirm,
  onRefresh,
}: {
  selection: ScoredMatchSelection;
  saving: boolean;
  error: ScoredMatchError | null;
  onCancel: () => void;
  onConfirm: (decision: ScoredMatchDecision) => void;
  onRefresh: () => void;
}) {
  const {
    roundIndex,
    matchIndex,
    entrantIds,
    entrantNames,
    matchLabel,
    winnerId: expectedWinnerId,
  } = selection;
  const [left, setLeft] = useState("");
  const [right, setRight] = useState("");
  const [tieWinner, setTieWinner] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const undoing = expectedWinnerId !== null;
  const numericScore: MatchScore = [Number(left), Number(right)];
  const score =
    left !== "" &&
    right !== "" &&
    numericScore.every(
      (points) =>
        Number.isInteger(points) && points >= 0 && points <= MAX_MATCH_SCORE,
    )
      ? numericScore
      : null;
  const automaticWinner = score ? scoreWinner(entrantIds, score) : null;
  const tied = score !== null && automaticWinner === null;
  const winnerId = tied ? tieWinner : automaticWinner;
  const canSave =
    undoing || (winnerId !== null && (!tied || Boolean(reason.trim())));
  const nameOf = (id: number) => entrantNames[entrantIds[0] === id ? 0 : 1];

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || error?.refresh || !canSave) return;
    const match = { roundIndex, matchIndex, expectedWinnerId, entrantIds };
    if (undoing) {
      onConfirm({ ...match, winnerId: null });
    } else if (score && winnerId !== null) {
      onConfirm({
        ...match,
        winnerId,
        score,
        ...(tied ? { tieBreakReason: reason.trim() } : {}),
      });
    }
  }

  return (
    <MatchActionDialog
      title={undoing ? "¿Deshacer resultado?" : "Cargar marcador"}
      description={
        undoing ? (
          <>
            El resultado de <strong>{nameOf(expectedWinnerId)}</strong> en{" "}
            {matchLabel} se quitará del tablero.
            {selection.clearsFinalTieBreaks &&
              " También se quitarán los desempates de la clasificación final."}
          </>
        ) : (
          matchLabel
        )
      }
      onCancel={() => {
        if (!saving) onCancel();
      }}
    >
      <form onSubmit={confirm}>
        {!undoing && (
          <>
            <div className="match-score-fields">
              <label>
                Puntos de {entrantNames[0]}
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={MAX_MATCH_SCORE}
                  step={1}
                  required
                  value={left}
                  onChange={(event) => setLeft(event.target.value)}
                  disabled={saving}
                />
              </label>
              <label>
                Puntos de {entrantNames[1]}
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={MAX_MATCH_SCORE}
                  step={1}
                  required
                  value={right}
                  onChange={(event) => setRight(event.target.value)}
                  disabled={saving}
                />
              </label>
            </div>
            {tied && (
              <div className="match-tie-break-fields">
                <label>
                  Ganador del desempate
                  <select
                    required
                    value={tieWinner ?? ""}
                    onChange={(event) =>
                      setTieWinner(
                        event.target.value ? Number(event.target.value) : null,
                      )
                    }
                    disabled={saving}
                  >
                    <option value="">Elegí al ganador</option>
                    {entrantIds.map((id, index) => (
                      <option key={id} value={id}>
                        {entrantNames[index]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Motivo del desempate
                  <textarea
                    required
                    maxLength={MAX_TIE_BREAK_REASON_LENGTH}
                    rows={3}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    disabled={saving}
                  />
                </label>
              </div>
            )}
            {winnerId !== null && (
              <p role="status">
                {selection.format === "swiss" ? "Gana" : "Avanza"}{" "}
                <strong>{nameOf(winnerId)}</strong> al confirmar.
              </p>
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
            onClick={onCancel}
            disabled={saving}
          >
            Cancelar
          </button>
          {error?.refresh ? (
            <button
              className="primary-button"
              type="button"
              onClick={onRefresh}
            >
              Recargar tablero
            </button>
          ) : (
            <button
              className="primary-button"
              type="submit"
              disabled={saving || !canSave}
            >
              {saving
                ? "Guardando…"
                : undoing
                  ? "Deshacer resultado"
                  : "Confirmar resultado"}
            </button>
          )}
        </div>
      </form>
    </MatchActionDialog>
  );
}
