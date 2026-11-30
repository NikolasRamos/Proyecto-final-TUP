import { useState } from "react";

import { MAX_TIE_BREAK_REASON_LENGTH } from "../../../shared/scored-match.ts";
import type {
  SwissStandingGroup,
  SwissTieBreak,
  SwissTieBreakDecision,
} from "../../../shared/swiss-standings.ts";
import { ApiError } from "../api/client";
import MatchActionDialog from "./MatchActionDialog";

export interface SwissTieBreakActions {
  save: (decision: SwissTieBreakDecision) => Promise<void>;
  refresh: () => void;
}

type TiedGroup = { group: SwissStandingGroup; tieBreak: SwissTieBreak | null };

function SwissTieBreakDialog({
  selection: { group, tieBreak },
  actions,
  onClose,
}: {
  selection: TiedGroup;
  actions: SwissTieBreakActions;
  onClose: () => void;
}) {
  const entrantIds = group.entrants.map(({ id }) => id);
  const names = new Map(group.entrants.map(({ id, name }) => [id, name]));
  const [order, setOrder] = useState(tieBreak?.order ?? entrantIds);
  const [reason, setReason] = useState(tieBreak?.reason ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{
    message: string;
    refresh: boolean;
  } | null>(null);

  function move(index: number, offset: number) {
    const next = [...order];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    setOrder(next);
  }

  async function save(next: SwissTieBreak | null) {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await actions.save({
        entrantIds,
        points: group.points,
        scoredPoints: group.scoredPoints,
        expected: tieBreak,
        tieBreak: next,
      });
      onClose();
    } catch (cause) {
      setError({
        message:
          cause instanceof ApiError
            ? cause.message
            : "No se pudo guardar el desempate. Volvé a intentar.",
        refresh: cause instanceof ApiError && cause.status === 409,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <MatchActionDialog
      title={`Desempatar el puesto ${group.place}`}
      description="Ordená a los inscritos y explicá el criterio que usaste."
      onCancel={() => {
        if (!saving) onClose();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (reason.trim() && !error?.refresh)
            void save({ order, reason: reason.trim() });
        }}
      >
        <ol className="swiss-tie-order">
          {order.map((id, index) => (
            <li key={id}>
              <span>
                {group.place + index}. {names.get(id)}
              </span>
              <button
                type="button"
                className="match-score-button"
                aria-label={`Subir a ${names.get(id)}`}
                disabled={saving || index === 0}
                onClick={() => move(index, -1)}
              >
                ↑
              </button>
              <button
                type="button"
                className="match-score-button"
                aria-label={`Bajar a ${names.get(id)}`}
                disabled={saving || index === order.length - 1}
                onClick={() => move(index, 1)}
              >
                ↓
              </button>
            </li>
          ))}
        </ol>
        <div className="match-tie-break-fields">
          <label>
            Justificación del orden
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={MAX_TIE_BREAK_REASON_LENGTH}
              rows={3}
              required
              disabled={saving}
            />
          </label>
        </div>
        {error && (
          <p className="feedback-message feedback-error" role="alert">
            {error.message}
          </p>
        )}
        <div className="match-result-actions">
          <button
            className="secondary-button"
            type="button"
            onClick={onClose}
            disabled={saving}
          >
            Cancelar
          </button>
          {error?.refresh ? (
            <button
              className="primary-button"
              type="button"
              onClick={() => {
                onClose();
                actions.refresh();
              }}
            >
              Recargar clasificación
            </button>
          ) : (
            <>
              {tieBreak && (
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => void save(null)}
                  disabled={saving}
                >
                  Compartir puesto
                </button>
              )}
              <button
                className="primary-button"
                type="submit"
                disabled={saving || !reason.trim()}
              >
                {saving ? "Guardando…" : "Guardar desempate"}
              </button>
            </>
          )}
        </div>
      </form>
    </MatchActionDialog>
  );
}

export default function SwissTieBreaksPanel({
  groups,
  actions,
}: {
  groups: TiedGroup[];
  actions?: SwissTieBreakActions;
}) {
  const [selection, setSelection] = useState<TiedGroup | null>(null);
  if (
    !groups.some(({ tieBreak }) => tieBreak) &&
    (!actions || groups.length === 0)
  )
    return null;

  return (
    <section
      className="match-panel swiss-tie-breaks"
      aria-label="Desempates de clasificación"
    >
      <h3>Desempates de clasificación</h3>
      <ul className="match-fixtures">
        {groups
          .filter(({ tieBreak }) => actions || tieBreak)
          .map(({ group, tieBreak }) => (
            <li key={group.place}>
              <strong>
                {tieBreak
                  ? `Desempate del puesto ${group.place}`
                  : `Puesto ${group.place} compartido`}
              </strong>
              <p className="match-note">
                {group.entrants.map(({ name }) => name).join(", ")}
              </p>
              {tieBreak && (
                <details className="match-tie-break">
                  <summary>Justificación del puesto {group.place}</summary>
                  <p>{tieBreak.reason}</p>
                </details>
              )}
              {actions && (
                <div className="match-fixture-actions">
                  <button
                    className="match-score-button"
                    type="button"
                    onClick={() => setSelection({ group, tieBreak })}
                  >
                    {tieBreak
                      ? `Editar desempate del puesto ${group.place}`
                      : `Desempatar el puesto ${group.place}`}
                  </button>
                </div>
              )}
            </li>
          ))}
      </ul>
      {selection && actions && (
        <SwissTieBreakDialog
          selection={selection}
          actions={actions}
          onClose={() => setSelection(null)}
        />
      )}
    </section>
  );
}
