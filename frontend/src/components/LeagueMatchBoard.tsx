import { type FormEvent, useId, useState } from "react";

import {
  firstPendingLeagueRound,
  isLeagueComplete,
  leagueMatchKey,
  leagueScoresByMatch,
  MAX_LEAGUE_SCORE,
  type LeagueResultDecision,
  type LeagueScore,
} from "../../../shared/league-results.ts";
import { ApiError } from "../api/client";
import type { TournamentInitialDraw } from "../api/matches.api";
import MatchActionDialog from "./MatchActionDialog";

export interface LeagueBoardActions {
  saveResult: (decision: LeagueResultDecision) => Promise<void>;
  finish: () => Promise<void>;
  refresh: () => void;
}

type MatchAction =
  | { kind: "finish" }
  | {
      kind: "score" | "undo";
      roundIndex: number;
      matchIndex: number;
      left: string;
      right: string;
      score: LeagueScore | null;
    };

function slotIds(
  slot: TournamentInitialDraw["sections"][number]["slots"][number],
) {
  return "teamIds" in slot ? slot.teamIds : slot.participantIds;
}

function leagueStandings(
  draw: TournamentInitialDraw,
  scores: ReadonlyMap<string, LeagueScore>,
) {
  const entrants = "teams" in draw ? draw.teams : draw.participants;
  const standings = new Map(
    entrants.map((entrant) => [
      entrant.id,
      {
        ...entrant,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        for: 0,
        against: 0,
        points: 0,
      },
    ]),
  );

  draw.sections.forEach(({ slots }, roundIndex) => {
    slots.forEach((slot, matchIndex) => {
      if (slot.kind !== "match") return;
      const score = scores.get(leagueMatchKey(roundIndex, matchIndex));
      const [leftId, rightId] = slotIds(slot);
      const left = standings.get(leftId);
      const right = standings.get(rightId);
      if (!score || !left || !right) return;
      const [leftScore, rightScore] = score;

      left.played += 1;
      right.played += 1;
      left.for += leftScore;
      left.against += rightScore;
      right.for += rightScore;
      right.against += leftScore;

      if (leftScore === rightScore) {
        left.drawn += 1;
        right.drawn += 1;
        left.points += 1;
        right.points += 1;
      } else {
        const [winner, loser] =
          leftScore > rightScore ? [left, right] : [right, left];
        winner.won += 1;
        winner.points += 3;
        loser.lost += 1;
      }
    });
  });

  return [...standings.values()]
    .map((entrant) => ({
      ...entrant,
      difference: entrant.for - entrant.against,
    }))
    .sort(
      (a, b) =>
        b.points - a.points || b.difference - a.difference || b.for - a.for,
    );
}

export default function LeagueMatchBoard({
  draw,
  actions,
  finished = false,
}: {
  draw: TournamentInitialDraw;
  actions?: LeagueBoardActions;
  finished?: boolean;
}) {
  const dateSelectId = useId();
  const [selectedRound, setSelectedRound] = useState<number | null>(null);
  const [action, setAction] = useState<MatchAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{
    message: string;
    refresh: boolean;
  } | null>(null);
  const [notice, setNotice] = useState("");
  const scores = leagueScoresByMatch(draw.leagueResults);
  const firstPending = firstPendingLeagueRound(draw.sections, scores);
  const roundIndex =
    selectedRound ??
    (firstPending === -1
      ? Math.max(0, draw.sections.length - 1)
      : firstPending);
  const round = draw.sections[roundIndex];
  const standings = leagueStandings(draw, scores);
  const names = new Map(standings.map(({ id, name }) => [id, name]));
  const canFinish = isLeagueComplete(draw.sections, draw.leagueResults);
  const nameOf = (id: number) => names.get(id) ?? `Inscripción #${id}`;

  function startAction(next: MatchAction) {
    setError(null);
    setNotice("");
    setAction(next);
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || !actions || busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      if (action.kind === "finish") {
        await actions.finish();
        setNotice("Liga finalizada.");
      } else {
        const score: LeagueScore | null =
          action.kind === "undo"
            ? null
            : [Number(form.get("left")), Number(form.get("right"))];
        await actions.saveResult({
          roundIndex: action.roundIndex,
          matchIndex: action.matchIndex,
          score,
          expectedScore: action.score,
        });
        setNotice(
          action.kind === "undo"
            ? "Resultado deshecho."
            : "Resultado guardado.",
        );
      }
      setAction(null);
    } catch (cause) {
      setError({
        message:
          cause instanceof ApiError
            ? cause.message
            : "No se pudo guardar el cambio. Volvé a intentar.",
        refresh: cause instanceof ApiError && cause.status === 409,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {notice && (
        <p className="feedback-message feedback-success" role="status">
          {notice}
        </p>
      )}
      <div className="match-league">
        <div
          className="match-table-wrap league-table-wrap"
          tabIndex={0}
          role="region"
          aria-label="Posiciones de la liga"
        >
          <table className="match-table">
            <caption>
              {finished ? "Tabla final de posiciones" : "Tabla de posiciones"}
            </caption>
            <thead>
              <tr>
                <th scope="col">
                  {"teams" in draw ? "Equipo" : "Participante"}
                </th>
                <th scope="col">
                  <abbr title="Partidas jugadas">PJ</abbr>
                </th>
                <th scope="col">
                  <abbr title="Ganadas">G</abbr>
                </th>
                <th scope="col">
                  <abbr title="Empatadas">E</abbr>
                </th>
                <th scope="col">
                  <abbr title="Perdidas">P</abbr>
                </th>
                <th scope="col">
                  <abbr title="Diferencia de marcador">Dif.</abbr>
                </th>
                <th scope="col">
                  <abbr title="Puntos">Pts.</abbr>
                </th>
              </tr>
            </thead>
            <tbody>
              {standings.map((standing) => (
                <tr key={standing.id}>
                  <th scope="row">{standing.name}</th>
                  <td>{standing.played}</td>
                  <td>{standing.won}</td>
                  <td>{standing.drawn}</td>
                  <td>{standing.lost}</td>
                  <td>{standing.difference}</td>
                  <td>
                    <strong>{standing.points}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {round && (
          <section className="match-panel">
            <div className="league-round-heading">
              <h3>{round.title}</h3>
              {draw.sections.length > 1 && (
                <div className="league-round-select">
                  <label htmlFor={dateSelectId}>Elegir fecha</label>
                  <select
                    id={dateSelectId}
                    value={roundIndex}
                    onChange={(event) =>
                      setSelectedRound(Number(event.target.value))
                    }
                  >
                    {draw.sections.map(({ title }, index) => (
                      <option key={title} value={index}>
                        {title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <ul
              className="match-fixtures"
              aria-label={`Cruces de ${round.title}`}
            >
              {round.slots.map((slot, matchIndex) => {
                const [leftId, rightId] = slotIds(slot);
                const left = nameOf(leftId);
                if (slot.kind === "bye") {
                  return (
                    <li key={matchIndex} className="match-free">
                      <strong>{left}</strong>
                      <span className="match-tag">Libre</span>
                    </li>
                  );
                }
                const right = nameOf(rightId);
                const score =
                  scores.get(leagueMatchKey(roundIndex, matchIndex)) ?? null;
                return (
                  <li key={matchIndex}>
                    <div className="match-duel">
                      <span>{left}</span>
                      <span className="match-versus">
                        {score ? score.join(" - ") : "vs."}
                      </span>
                      <span>{right}</span>
                    </div>
                    {actions && (
                      <div className="league-fixture-actions">
                        <button
                          className="inline-action"
                          type="button"
                          aria-label={`${score ? "Editar marcador" : "Cargar marcador"} de ${left} contra ${right}`}
                          onClick={() =>
                            startAction({
                              kind: "score",
                              roundIndex,
                              matchIndex,
                              left,
                              right,
                              score,
                            })
                          }
                        >
                          {score ? "Editar marcador" : "Cargar marcador"}
                        </button>
                        {score && (
                          <button
                            className="inline-action"
                            type="button"
                            aria-label={`Deshacer resultado de ${left} contra ${right}`}
                            onClick={() =>
                              startAction({
                                kind: "undo",
                                roundIndex,
                                matchIndex,
                                left,
                                right,
                                score,
                              })
                            }
                          >
                            Deshacer
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
      {actions && canFinish && (
        <div className="league-fixture-actions">
          <button
            className="primary-button"
            type="button"
            onClick={() => startAction({ kind: "finish" })}
          >
            Finalizar liga
          </button>
        </div>
      )}
      {action && actions && (
        <MatchActionDialog
          title={
            action.kind === "finish"
              ? "¿Finalizar la liga?"
              : action.kind === "undo"
                ? "¿Deshacer resultado?"
                : "Confirmar marcador"
          }
          description={
            action.kind === "finish"
              ? "La tabla quedará como resultado final de la liga. Después del cierre se bloquea la edición de los marcadores."
              : `${draw.sections[action.roundIndex].title} · ${action.left} contra ${action.right}`
          }
          onCancel={() => {
            if (!busy) setAction(null);
          }}
        >
          <form onSubmit={(event) => void confirm(event)}>
            {action.kind === "score" && (
              <div className="league-score-fields">
                <label>
                  {action.left}
                  <input
                    name="left"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={MAX_LEAGUE_SCORE}
                    step={1}
                    required
                    defaultValue={action.score?.[0]}
                    disabled={busy}
                  />
                </label>
                <label>
                  {action.right}
                  <input
                    name="right"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={MAX_LEAGUE_SCORE}
                    step={1}
                    required
                    defaultValue={action.score?.[1]}
                    disabled={busy}
                  />
                </label>
              </div>
            )}
            {action.kind === "undo" && (
              <p>
                Se quitará el marcador {action.score?.join(" - ")} y se
                recalcularán las posiciones.
              </p>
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
                onClick={() => setAction(null)}
              >
                Cancelar
              </button>
              {error?.refresh ? (
                <button
                  className="primary-button"
                  type="button"
                  onClick={() => {
                    setAction(null);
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
                    : action.kind === "finish"
                      ? "Confirmar cierre"
                      : action.kind === "undo"
                        ? "Deshacer resultado"
                        : "Guardar resultado"}
                </button>
              )}
            </div>
          </form>
        </MatchActionDialog>
      )}
    </>
  );
}
