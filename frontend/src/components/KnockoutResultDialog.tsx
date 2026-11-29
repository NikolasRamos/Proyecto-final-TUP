import type { KnockoutSelection } from "./TournamentMatchBoard";
import MatchActionDialog from "./MatchActionDialog";

export interface KnockoutResultError {
  message: string;
  refresh: boolean;
}

export default function KnockoutResultDialog({
  selection,
  saving,
  error,
  onCancel,
  onConfirm,
  onRefresh,
}: {
  selection: KnockoutSelection;
  saving: boolean;
  error: KnockoutResultError | null;
  onCancel: () => void;
  onConfirm: () => void;
  onRefresh: () => void;
}) {
  const undoing = selection.decision.winnerId === null;

  return (
    <MatchActionDialog
      title={undoing ? "¿Deshacer resultado?" : "¿Confirmar ganador?"}
      description={
        undoing ? (
          <>
            El resultado de <strong>{selection.name}</strong> en{" "}
            {selection.matchLabel} se quitará de la llave.
          </>
        ) : (
          <>
            Vas a marcar a <strong>{selection.name}</strong> como ganador de{" "}
            {selection.matchLabel}.
          </>
        )
      }
      onCancel={() => {
        if (!saving) onCancel();
      }}
    >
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
          <button className="primary-button" type="button" onClick={onRefresh}>
            Recargar tablero
          </button>
        ) : (
          <button
            className="primary-button"
            type="button"
            onClick={onConfirm}
            disabled={saving}
          >
            {saving
              ? "Guardando…"
              : undoing
                ? "Deshacer resultado"
                : "Confirmar ganador"}
          </button>
        )}
      </div>
    </MatchActionDialog>
  );
}
