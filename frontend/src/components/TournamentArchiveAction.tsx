import { useState } from "react";

import { MAX_TOURNAMENT_ARCHIVE_REASON_LENGTH } from "../../../shared/tournament-archive.ts";
import { ApiError } from "../api/client";
import { updateTournamentArchive } from "../api/tournaments.api";
import type { Tournament, TournamentResponse } from "../types/tournament";
import MatchActionDialog from "./MatchActionDialog";

export default function TournamentArchiveAction({
  tournament,
  token,
  onUpdated,
}: {
  tournament: Tournament;
  token: string;
  onUpdated: (response: TournamentResponse) => void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const restoring = Boolean(tournament.isArchived);
  const action = restoring ? "Restaurar torneo" : "Retirar torneo";

  async function confirm() {
    if (saving || (!restoring && !reason.trim())) return;
    setSaving(true);
    setError("");
    try {
      const response = await updateTournamentArchive(
        tournament.id,
        restoring ? null : reason.trim(),
        token,
      );
      setOpen(false);
      onUpdated(response);
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : "No se pudo actualizar el torneo. Volvé a intentar.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        className={restoring ? "primary-button" : "danger-button"}
        type="button"
        onClick={() => {
          setReason("");
          setError("");
          setOpen(true);
        }}
      >
        {action}
      </button>
      {open && (
        <MatchActionDialog
          title={restoring ? "¿Restaurar el torneo?" : "¿Retirar el torneo?"}
          description={
            restoring
              ? "El torneo volverá a su estado anterior con sus inscripciones y resultados."
              : "El torneo dejará de aparecer en los listados y quedará bloqueado. Podrás restaurarlo con sus inscripciones y resultados."
          }
          onCancel={() => {
            if (!saving) setOpen(false);
          }}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void confirm();
            }}
          >
            {!restoring && (
              <div className="match-tie-break-fields">
                <label>
                  Motivo del retiro
                  <textarea
                    required
                    rows={4}
                    maxLength={MAX_TOURNAMENT_ARCHIVE_REASON_LENGTH}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    disabled={saving}
                  />
                </label>
              </div>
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
                onClick={() => setOpen(false)}
                disabled={saving}
              >
                Cancelar
              </button>
              <button
                className={restoring ? "primary-button" : "danger-button"}
                type="submit"
                disabled={saving || (!restoring && !reason.trim())}
              >
                {saving ? "Guardando…" : action}
              </button>
            </div>
          </form>
        </MatchActionDialog>
      )}
    </>
  );
}
