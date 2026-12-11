import {
  isSwissComplete,
  swissResultKey,
  swissResultsByKey,
  swissSlotIds,
} from "../../../shared/swiss-results.ts";
import {
  findSwissTieBreak,
  swissStandingGroups,
} from "../../../shared/swiss-standings.ts";
import type { TournamentInitialDraw } from "../api/matches.api";
import type { ScoredMatchSelection } from "./ScoredMatchDialog";
import SwissScheduleDialog, {
  type SwissScheduleActions,
  type SwissScheduleSelection,
} from "./SwissScheduleDialog";
import SwissTieBreaksPanel, {
  type SwissTieBreakActions,
} from "./SwissTieBreaksPanel";
import TournamentFinishAction from "./TournamentFinishAction";

const scheduleDate = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "medium",
  timeStyle: "short",
});

export default function SwissBoard({
  draw,
  roundLimit,
  finished,
  onDecision,
  finish,
  tieBreakActions,
  scheduleActions,
}: {
  draw: TournamentInitialDraw;
  roundLimit: number;
  finished: boolean;
  onDecision?: (selection: ScoredMatchSelection) => void;
  finish?: { onFinish: () => Promise<void>; onRefresh: () => void };
  tieBreakActions?: SwissTieBreakActions;
  scheduleActions?: SwissScheduleActions;
}) {
  const [scheduleSelection, setScheduleSelection] =
    useState<SwissScheduleSelection | null>(null);
  const schedule = new Map(
    draw.swissSchedule?.map((entry) => [
      swissResultKey(entry.roundIndex, entry.matchIndex),
      entry,
    ]),
  );
  const results = swissResultsByKey(draw.results);
  const complete = isSwissComplete(draw, roundLimit);
  const finalRanking = complete || finished;
  const groups = swissStandingGroups(draw, finalRanking).map((group) => ({
    group,
    tieBreak: finalRanking
      ? findSwissTieBreak(group, draw.swissTieBreaks)
      : null,
  }));
  const standings = new Map(
    groups.flatMap(({ group }) =>
      group.entrants.map((entry) => [entry.id, entry]),
    ),
  );
  const nameOf = (id: number) =>
    standings.get(id)?.name ?? `Inscripción #${id}`;
  const ranking = groups.flatMap(({ group, tieBreak }) => {
    if (!tieBreak)
      return group.entrants.map((entrant) => ({
        ...entrant,
        place: group.place,
      }));
    return tieBreak.order.flatMap((id, index) => {
      const entrant = standings.get(id);
      return entrant ? [{ ...entrant, place: group.place + index }] : [];
    });
  });

  return (
    <>
      <div className="match-table-wrap swiss-standings">
        <table className="match-table">
          <caption>
            {finished ? "Clasificación final" : "Clasificación del Suizo"}
          </caption>
          <thead>
            <tr>
              <th scope="col">Pos.</th>
              <th scope="col">{"teams" in draw ? "Equipo" : "Participante"}</th>
              <th scope="col">Victorias</th>
              <th scope="col">Tantos a favor</th>
              <th scope="col">Pts.</th>
            </tr>
          </thead>
          <tbody>
            {ranking.map(({ id, name, wins, points, scoredPoints, place }) => (
              <tr key={id}>
                <td>{place}</td>
                <th scope="row">{name}</th>
                <td>{wins}</td>
                <td>{scoredPoints}</td>
                <td>
                  <strong>{points}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {finalRanking && (
        <SwissTieBreaksPanel
          groups={groups.filter(({ group }) => group.entrants.length > 1)}
          actions={complete && !finished ? tieBreakActions : undefined}
        />
      )}
      {complete && finish && <TournamentFinishAction {...finish} />}
      {roundLimit > 1 && (
        <p className="match-scroll-hint">Deslizá para ver más rondas.</p>
      )}
      <div
        className="match-scroll"
        role="region"
        aria-label="Rondas del torneo Suizo"
        tabIndex={0}
      >
        <div className="match-swiss">
          {Array.from({ length: roundLimit }, (_, roundIndex) => {
            const round = draw.sections[roundIndex];
            const title = round?.title ?? `Ronda ${roundIndex + 1}`;
            const locked = draw.results?.some(
              (result) => result.roundIndex > roundIndex,
            );
            return (
              <section
                className={`match-swiss-round${roundIndex === 0 ? " match-swiss-start" : ""}`}
                key={roundIndex}
              >
                <h3>{title}</h3>
                {roundIndex === 0 && (
                  <span className="match-tag match-tag-accent">
                    0–0 · Inicio
                  </span>
                )}
                {round ? (
                  <ul
                    className="match-fixtures"
                    aria-label={`Cruces de ${title}`}
                  >
                    {round.slots.map((slot, matchIndex) => {
                      const [left, right] = swissSlotIds(slot);
                      if (slot.kind === "bye") {
                        return (
                          <li className="match-free" key={matchIndex}>
                            <strong>{nameOf(left)}</strong>
                            <span className="match-tag">Libre · +1 punto</span>
                          </li>
                        );
                      }
                      const result = results.get(
                        swissResultKey(roundIndex, matchIndex),
                      );
                      const matchLabel = `${title} · cruce ${matchIndex + 1}`;
                      const winner = result?.winnerId;
                      const entry = schedule.get(
                        swissResultKey(roundIndex, matchIndex),
                      );
                      const scheduleLabel = entry
                        ? "Reprogramar partida"
                        : "Programar partida";
                      return (
                        <li key={matchIndex}>
                          <div className="match-duel">
                            <span>{nameOf(left)}</span>
                            <span className="match-versus">
                              {result?.score?.join(" - ") ?? "vs."}
                            </span>
                            <span>{nameOf(right)}</span>
                          </div>
                          {entry && (
                            <p className="match-note">
                              <time dateTime={entry.scheduledAt}>
                                {scheduleDate.format(
                                  new Date(entry.scheduledAt),
                                )}
                              </time>
                            </p>
                          )}
                          {entry?.reason && (
                            <details className="match-tie-break">
                              <summary>Motivo de la fecha</summary>
                              <p>{entry.reason}</p>
                            </details>
                          )}
                          {winner !== undefined && (
                            <p className="match-note">
                              Ganó <strong>{nameOf(winner)}</strong>
                            </p>
                          )}
                          {result?.tieBreakReason && (
                            <details className="match-tie-break">
                              <summary>Motivo del desempate</summary>
                              <p>{result.tieBreakReason}</p>
                            </details>
                          )}
                          {onDecision && !locked && (
                            <div className="match-fixture-actions">
                              <button
                                className="match-score-button"
                                type="button"
                                aria-label={`${result ? "Deshacer resultado" : "Cargar marcador"} de ${matchLabel}`}
                                onClick={() =>
                                  onDecision({
                                    format: "swiss",
                                    roundIndex,
                                    matchIndex,
                                    entrantIds: [left, right],
                                    entrantNames: [nameOf(left), nameOf(right)],
                                    winnerId: winner ?? null,
                                    clearsFinalTieBreaks: Boolean(
                                      draw.swissTieBreaks?.length,
                                    ),
                                    matchLabel,
                                  })
                                }
                              >
                                {result
                                  ? "Deshacer resultado"
                                  : "Cargar marcador"}
                              </button>
                              {scheduleActions && !result && (
                                <button
                                  className="match-score-button"
                                  type="button"
                                  aria-label={`${scheduleLabel} de ${matchLabel}`}
                                  onClick={() =>
                                    setScheduleSelection({
                                      roundIndex,
                                      matchIndex,
                                      entrantIds: [left, right],
                                      label: `${matchLabel} · ${nameOf(left)} vs. ${nameOf(right)}`,
                                      entry,
                                    })
                                  }
                                >
                                  {scheduleLabel}
                                </button>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="match-waiting">
                    <strong>Cruces por definir</strong>
                    <p>
                      Se empareja según los resultados de la ronda anterior.
                    </p>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>
      {scheduleActions && scheduleSelection && (
        <SwissScheduleDialog
          selection={scheduleSelection}
          actions={scheduleActions}
          close={() => setScheduleSelection(null)}
        />
      )}
    </>
  );
}
import { useState } from "react";
