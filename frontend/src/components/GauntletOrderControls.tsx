import { type FormEvent, useState } from "react";

import {
  gauntletSeedOrder,
  gauntletStepsFromDraw,
} from "../../../shared/gauntlet-ladder.ts";
import { ApiError } from "../api/client";
import {
  changeGauntletOrder,
  type TournamentInitialDraw,
} from "../api/matches.api";
import { updateTournamentStatus } from "../api/tournaments.api";
import type { Tournament } from "../types/tournament";
import MatchActionDialog from "./MatchActionDialog";

interface Props {
  tournament: Tournament;
  draw: TournamentInitialDraw;
  token: string;
  onSaved: (draw: TournamentInitialDraw) => void;
  onStart: (tournament: Tournament) => void;
  onRefresh: () => void;
}

export default function GauntletOrderControls(props: Props) {
  const { tournament, draw } = props;
  const order = gauntletSeedOrder(draw);
  const revision = draw.gauntletAdjustment?.revision ?? 0;
  if (order.length < 2) return null;

  if (tournament.status === "preparing") {
    return (
      <GauntletOrderForm key={`opening:${revision}`} {...props} order={order} />
    );
  }
  const steps = gauntletStepsFromDraw(draw);
  const roundIndex = steps.findIndex(({ result }) => !result);
  const incumbent = steps[roundIndex]?.entrants[0];
  const remaining = order.slice(roundIndex + 1);
  if (roundIndex < 1 || incumbent == null || remaining.length < 2) return null;

  return (
    <GauntletOrderForm
      key={`${roundIndex}:${incumbent}:${revision}`}
      {...props}
      order={remaining}
      nextDuel={{ roundIndex, incumbent }}
    />
  );
}

function GauntletOrderForm({
  tournament,
  draw,
  token,
  onSaved,
  onStart,
  onRefresh,
  order,
  nextDuel,
}: Props & {
  order: number[];
  nextDuel?: { roundIndex: number; incumbent: number };
}) {
  const [first, setFirst] = useState(order[0]);
  const [second, setSecond] = useState(order[1]);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<{
    message: string;
    stale: boolean;
  } | null>(null);
  const revision = draw.gauntletAdjustment?.revision ?? 0;
  const entrants = "teams" in draw ? draw.teams : draw.participants;
  const names = new Map(entrants.map(({ id, name }) => [id, name]));
  const nameOf = (id: number) => names.get(id) ?? `Inscripción #${id}`;
  const changed = first !== order[0] || (!nextDuel && second !== order[1]);

  async function save(operation: () => Promise<void>) {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await operation();
    } catch (cause) {
      setError({
        message:
          cause instanceof ApiError
            ? cause.message
            : "No se pudo guardar el cambio de Gauntlet.",
        stale: cause instanceof ApiError && cause.status === 409,
      });
    } finally {
      setSaving(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!changed || error?.stale) return;
    void save(async () => {
      const { data } = await changeGauntletOrder(
        tournament.id,
        nextDuel
          ? {
              kind: "challenger",
              roundIndex: nextDuel.roundIndex,
              entrantId: first,
              expectedIncumbentId: nextDuel.incumbent,
              expectedRevision: revision,
            }
          : {
              kind: "opening",
              entrantIds: [first, second],
              expectedRevision: revision,
            },
        token,
      );
      onSaved(data);
    });
  }

  const feedback = error && (
    <div role="alert" className="feedback-message feedback-error">
      <p>{error.message}</p>
      {error.stale && (
        <button className="secondary-button" type="button" onClick={onRefresh}>
          Recargar tablero
        </button>
      )}
    </div>
  );

  return (
    <section className="knockout-setup" aria-labelledby="gauntlet-order-title">
      <h3 id="gauntlet-order-title">
        {nextDuel ? "Próximo desafiante" : "Preparar duelo inicial"}
      </h3>
      <p>
        {nextDuel
          ? `Elegí quién enfrenta a ${nameOf(nextDuel.incumbent)} o jugá con el orden actual.`
          : "Usá el duelo sorteado o elegí quiénes empiezan."}
      </p>
      <form onSubmit={submit}>
        <div className="knockout-setup-fields">
          <label className="filter-field">
            {nextDuel ? "Desafiante" : "Primer participante"}
            <select
              value={first}
              disabled={saving}
              onChange={(event) => setFirst(Number(event.target.value))}
            >
              {order.map((id) => (
                <option
                  key={id}
                  value={id}
                  disabled={!nextDuel && id === second}
                >
                  {nameOf(id)}
                </option>
              ))}
            </select>
          </label>
          {!nextDuel && (
            <label className="filter-field">
              Segundo participante
              <select
                value={second}
                disabled={saving}
                onChange={(event) => setSecond(Number(event.target.value))}
              >
                {order.map((id) => (
                  <option key={id} value={id} disabled={id === first}>
                    {nameOf(id)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="detail-actions">
          <button
            className="secondary-button"
            type="submit"
            disabled={saving || error?.stale || !changed}
          >
            {nextDuel ? "Guardar desafiante" : "Guardar duelo inicial"}
          </button>
          {!nextDuel && (
            <button
              className="primary-button"
              type="button"
              disabled={saving || error?.stale || changed}
              onClick={() => {
                setError(null);
                setConfirming(true);
              }}
            >
              Confirmar duelo e iniciar
            </button>
          )}
        </div>
      </form>
      {!confirming && feedback}
      {confirming && (
        <MatchActionDialog
          title="¿Iniciar Gauntlet?"
          description="Se confirma el duelo inicial y se habilita la carga de marcadores."
          onCancel={() => {
            if (!saving) setConfirming(false);
          }}
        >
          {feedback}
          <div className="match-result-actions">
            <button
              className="secondary-button"
              type="button"
              disabled={saving}
              onClick={() => setConfirming(false)}
            >
              Cancelar
            </button>
            <button
              className="primary-button"
              type="button"
              disabled={saving || error?.stale}
              onClick={() =>
                void save(async () => {
                  const { data } = await updateTournamentStatus(
                    tournament.id,
                    "in_progress",
                    token,
                    revision,
                  );
                  onStart(data);
                })
              }
            >
              {saving ? "Iniciando…" : "Iniciar torneo"}
            </button>
          </div>
        </MatchActionDialog>
      )}
    </section>
  );
}
