import { type FormEvent, useState } from "react";

import {
  SWISS_SCHEDULE_REASON_LIMIT,
  type SwissScheduleDecision,
  type SwissScheduleEntry,
} from "../../../shared/swiss-schedule.ts";
import { ApiError } from "../api/client";
import MatchActionDialog from "./MatchActionDialog";

export type SwissScheduleActions = {
  save: (decision: SwissScheduleDecision) => Promise<void>;
  refresh: () => void;
};

export type SwissScheduleSelection = Pick<
  SwissScheduleDecision,
  "roundIndex" | "matchIndex" | "entrantIds"
> & { label: string; entry?: SwissScheduleEntry };

function toLocalInputValue(scheduledAt?: string) {
  if (!scheduledAt) return "";
  const date = new Date(scheduledAt);
  const localTime = date.getTime() - date.getTimezoneOffset() * 60_000;
  return new Date(localTime).toISOString().slice(0, 16);
}

export default function SwissScheduleDialog({
  selection,
  actions,
  close,
}: {
  selection: SwissScheduleSelection;
  actions: SwissScheduleActions;
  close: () => void;
}) {
  const [date, setDate] = useState(() =>
    toLocalInputValue(selection.entry?.scheduledAt),
  );
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{
    message: string;
    refresh: boolean;
  } | null>(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const time = new Date(date);
    if (
      saving ||
      error?.refresh ||
      !reason.trim() ||
      !Number.isFinite(time.getTime())
    )
      return;
    setError(null);
    setSaving(true);
    try {
      await actions.save({
        roundIndex: selection.roundIndex,
        matchIndex: selection.matchIndex,
        entrantIds: selection.entrantIds,
        expectedRevision: selection.entry?.revision ?? 0,
        scheduledAt: time.toISOString(),
        reason: reason.trim(),
      });
      close();
    } catch (cause) {
      setError({
        message:
          cause instanceof ApiError
            ? cause.message
            : "No se pudo guardar la fecha. Volvé a intentar.",
        refresh:
          cause instanceof ApiError &&
          (cause.status === 409 || cause.status === 404),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <MatchActionDialog
      title={selection.entry ? "Reprogramar partida" : "Programar partida"}
      description={selection.label}
      onCancel={() => {
        if (!saving) close();
      }}
    >
      <form onSubmit={(event) => void save(event)}>
        <label className="filter-field">
          Fecha y hora local
          <input
            type="datetime-local"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            disabled={saving}
            required
          />
        </label>
        <label className="filter-field">
          Motivo
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            disabled={saving}
            maxLength={SWISS_SCHEDULE_REASON_LIMIT}
            required
          />
        </label>
        {error && (
          <p className="feedback-message feedback-error" role="alert">
            {error.message}
          </p>
        )}
        <div className="match-result-actions">
          <button
            className="secondary-button"
            type="button"
            disabled={saving}
            onClick={close}
          >
            Cancelar
          </button>
          {error?.refresh ? (
            <button
              className="primary-button"
              type="button"
              onClick={() => {
                close();
                actions.refresh();
              }}
            >
              Recargar tablero
            </button>
          ) : (
            <button
              className="primary-button"
              type="submit"
              disabled={saving || !reason.trim()}
            >
              {saving ? "Guardando…" : "Guardar fecha"}
            </button>
          )}
        </div>
      </form>
    </MatchActionDialog>
  );
}
