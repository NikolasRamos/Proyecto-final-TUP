import { useState } from "react";

import {
  tournamentCalendarDate,
  type TournamentDeadlineDecision,
} from "../../../shared/tournament-deadline.ts";
import { ApiError } from "../api/client";
import { resolveTournamentDeadline } from "../api/tournaments.api";
import type { Tournament, TournamentResponse } from "../types/tournament";
import MatchActionDialog from "./MatchActionDialog";

export default function TournamentDeadlineAction({
  tournament,
  token,
  onUpdated,
}: {
  tournament: Tournament;
  token: string;
  onUpdated: (response: TournamentResponse) => void;
}) {
  const [action, setAction] = useState<
    TournamentDeadlineDecision["action"] | null
  >(null);
  const [endDate, setEndDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const extending = action === "extend";

  async function confirm() {
    if (!action || saving) return;
    const expectedEndDate = tournament.endDate;
    const decision: TournamentDeadlineDecision =
      action === "extend"
        ? { action, endDate, expectedEndDate }
        : { action, expectedEndDate };
    setSaving(true);
    setError("");
    try {
      const response = await resolveTournamentDeadline(
        tournament.id,
        decision,
        token,
      );
      setAction(null);
      onUpdated(response);
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : "No se pudo actualizar el torneo.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      className="detail-card"
      aria-labelledby="tournament-deadline-title"
    >
      <h2 id="tournament-deadline-title">Venció el plazo del torneo</h2>
      <p>
        Podés ampliar la fecha de fin para seguir jugando o cerrar el torneo sin
        campeón.
      </p>
      <div className="detail-actions">
        <button
          className="secondary-button"
          type="button"
          onClick={() => {
            setError("");
            setEndDate("");
            setAction("extend");
          }}
        >
          Cambiar fecha de fin
        </button>
        <button
          className="danger-button"
          type="button"
          onClick={() => {
            setError("");
            setAction("close");
          }}
        >
          Cerrar sin campeón
        </button>
      </div>
      {action && (
        <MatchActionDialog
          title={
            extending
              ? "Cambiar fecha de fin"
              : "¿Cerrar el torneo sin campeón?"
          }
          description={
            extending
              ? "El torneo volverá a aparecer en el inicio con la nueva fecha."
              : "Se conservarán los resultados cargados. El torneo quedará cerrado y no sumará títulos al ranking."
          }
          onCancel={() => {
            if (!saving) setAction(null);
          }}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void confirm();
            }}
          >
            {extending && (
              <label className="filter-field">
                Nueva fecha de fin
                <input
                  type="date"
                  min={tournamentCalendarDate()}
                  value={endDate}
                  onChange={(event) => setEndDate(event.target.value)}
                  disabled={saving}
                  required
                />
              </label>
            )}
            {error && (
              <p className="feedback-message feedback-error" role="alert">
                {error}
              </p>
            )}
            <div className="match-result-actions">
              <button
                className="secondary-button"
                type="button"
                disabled={saving}
                onClick={() => setAction(null)}
              >
                Volver
              </button>
              <button
                className={extending ? "primary-button" : "danger-button"}
                type="submit"
                disabled={saving}
              >
                {saving
                  ? "Guardando…"
                  : extending
                    ? "Guardar fecha"
                    : "Confirmar cierre"}
              </button>
            </div>
          </form>
        </MatchActionDialog>
      )}
    </section>
  );
}
