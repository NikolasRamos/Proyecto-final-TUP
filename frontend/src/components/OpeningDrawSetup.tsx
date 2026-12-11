import { type FormEvent, useState } from "react";

import { fixtureSlotIds } from "../../../shared/league-results.ts";
import { ApiError } from "../api/client";
import {
  swapKnockoutSeeds,
  swapSwissOpening,
  type TournamentInitialDraw,
} from "../api/matches.api";
import { updateTournamentStatus } from "../api/tournaments.api";
import type { Tournament } from "../types/tournament";
import MatchActionDialog from "./MatchActionDialog";

export default function OpeningDrawSetup({
  tournamentId,
  token,
  draw,
  onSaved,
  onStart,
  onRefresh,
}: {
  tournamentId: number;
  token: string;
  draw: TournamentInitialDraw;
  onSaved: (draw: TournamentInitialDraw) => void;
  onStart: (tournament: Tournament) => void;
  onRefresh: () => void;
}) {
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{
    message: string;
    conflict: boolean;
  } | null>(null);
  const [notice, setNotice] = useState("");

  const entrants = "teams" in draw ? draw.teams : draw.participants;
  const names = new Map(entrants.map(({ id, name }) => [id, name]));
  const options =
    draw.sections[0]?.slots.flatMap((slot, index) =>
      fixtureSlotIds(slot).map((id, side) => ({
        id,
        label: `${names.get(id) ?? `Inscripción #${id}`} · Cruce ${index + 1} · ${slot.kind === "bye" ? "Pase libre" : `Posición ${side + 1}`}`,
      })),
    ) ?? [];
  const swiss = draw.format === "swiss";
  const revision =
    (swiss ? draw.swissAdjustment : draw.knockoutAdjustment)?.revision ?? 0;

  async function save(operation: () => Promise<void>) {
    if (saving) return;
    setSaving(true);
    setError(null);
    setNotice("");
    try {
      await operation();
    } catch (cause) {
      setError({
        message:
          cause instanceof ApiError
            ? cause.message
            : "No se pudo guardar el sorteo. Volvé a intentar.",
        conflict: cause instanceof ApiError && cause.status === 409,
      });
    } finally {
      setSaving(false);
    }
  }

  function handleSwap(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!first || !second || first === second || error?.conflict) return;
    void save(async () => {
      const swap = swiss ? swapSwissOpening : swapKnockoutSeeds;
      const { data } = await swap(
        tournamentId,
        [Number(first), Number(second)],
        revision,
        token,
      );
      onSaved(data);
      setFirst("");
      setSecond("");
      setNotice("Posiciones intercambiadas.");
    });
  }

  function handleStart() {
    void save(async () => {
      const { data } = await updateTournamentStatus(
        tournamentId,
        "in_progress",
        token,
        revision,
      );
      onStart(data);
    });
  }

  const feedback = error && (
    <div className="feedback-message feedback-error" role="alert">
      <p>{error.message}</p>
      {error.conflict && (
        <button type="button" className="secondary-button" onClick={onRefresh}>
          {swiss ? "Recargar primera ronda" : "Recargar llave"}
        </button>
      )}
    </div>
  );

  return (
    <section className="knockout-setup" aria-labelledby="knockout-setup-title">
      <h3 id="knockout-setup-title">
        {swiss ? "Preparar primera ronda" : "Preparar llave"}
      </h3>
      <p>
        Intercambiá dos posiciones de la primera ronda. Si una tiene pase libre,
        el pase lo recibe quien ocupe esa posición.
      </p>
      <form onSubmit={handleSwap}>
        <div className="knockout-setup-fields">
          <label className="filter-field">
            Primera posición
            <select
              value={first}
              disabled={saving}
              onChange={(event) => setFirst(event.target.value)}
            >
              <option value="">Elegí una posición</option>
              {options.map(({ id, label }) => (
                <option key={id} value={id} disabled={String(id) === second}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            Segunda posición
            <select
              value={second}
              disabled={saving}
              onChange={(event) => setSecond(event.target.value)}
            >
              <option value="">Elegí una posición</option>
              {options.map(({ id, label }) => (
                <option key={id} value={id} disabled={String(id) === first}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="detail-actions">
          <button
            className="secondary-button"
            type="submit"
            disabled={saving || !first || !second || error?.conflict}
          >
            Intercambiar posiciones
          </button>
          <button
            className="primary-button"
            type="button"
            disabled={
              saving ||
              Boolean(first || second) ||
              error?.conflict ||
              options.length < 2
            }
            onClick={() => {
              setError(null);
              setConfirming(true);
            }}
          >
            {swiss
              ? "Confirmar primera ronda e iniciar"
              : "Confirmar llave e iniciar"}
          </button>
        </div>
      </form>
      {notice && (
        <p className="feedback-message feedback-success" role="status">
          {notice}
        </p>
      )}
      {!confirming && feedback}
      {confirming && (
        <MatchActionDialog
          title={
            swiss
              ? "¿Confirmar la primera ronda e iniciar el torneo?"
              : "¿Confirmar la llave e iniciar el torneo?"
          }
          description={
            swiss
              ? "Se confirmarán los cruces iniciales. Las rondas siguientes se generarán según los resultados."
              : "Se habilitará la carga de resultados y las posiciones de la llave quedarán confirmadas."
          }
          onCancel={() => {
            if (!saving) setConfirming(false);
          }}
        >
          {feedback}
          <div className="match-result-actions">
            <button
              type="button"
              className="secondary-button"
              disabled={saving}
              onClick={() => setConfirming(false)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="primary-button"
              disabled={saving || error?.conflict}
              onClick={handleStart}
            >
              {saving ? "Iniciando…" : "Iniciar torneo"}
            </button>
          </div>
        </MatchActionDialog>
      )}
    </section>
  );
}
