import { useState } from "react";

import { ApiError } from "../api/client";
import MatchActionDialog from "./MatchActionDialog";

export default function KnockoutFinishAction({
  onFinish,
  onRefresh,
}: {
  onFinish: () => Promise<void>;
  onRefresh: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{
    message: string;
    refresh: boolean;
  } | null>(null);

  async function finish() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await onFinish();
      setOpen(false);
    } catch (cause) {
      setError({
        message:
          cause instanceof ApiError
            ? cause.message
            : "No se pudo finalizar el torneo. Volvé a intentar.",
        refresh: cause instanceof ApiError && cause.status === 409,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="match-finish-actions">
      <button
        className="primary-button"
        type="button"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        Finalizar torneo
      </button>
      {open && (
        <MatchActionDialog
          title="¿Finalizar el torneo?"
          description="Se conservará el ganador confirmado. El cierre bloquea los cambios en la llave."
          onCancel={() => {
            if (!saving) setOpen(false);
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
              disabled={saving}
              onClick={() => setOpen(false)}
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
                type="button"
                disabled={saving}
                onClick={() => void finish()}
              >
                {saving ? "Guardando…" : "Confirmar cierre"}
              </button>
            )}
          </div>
        </MatchActionDialog>
      )}
    </div>
  );
}
