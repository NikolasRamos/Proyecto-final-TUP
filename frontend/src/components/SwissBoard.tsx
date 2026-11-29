import {
  isSwissComplete,
  swissResultKey,
  swissResultsByKey,
  swissSlotIds,
} from "../../../shared/swiss-results.ts";
import type { TournamentInitialDraw } from "../api/matches.api";
import type { ScoredMatchSelection } from "./ScoredMatchDialog";
import TournamentFinishAction from "./TournamentFinishAction";

export default function SwissBoard({
  draw,
  roundLimit,
  finished,
  onDecision,
  finish,
}: {
  draw: TournamentInitialDraw;
  roundLimit: number;
  finished: boolean;
  onDecision?: (selection: ScoredMatchSelection) => void;
  finish?: { onFinish: () => Promise<void>; onRefresh: () => void };
}) {
  const entrants = "teams" in draw ? draw.teams : draw.participants;
  const results = swissResultsByKey(draw.results);
  const standings = new Map(
    entrants.map((entry) => [entry.id, { ...entry, wins: 0, points: 0 }]),
  );
  const nameOf = (id: number) =>
    standings.get(id)?.name ?? `Inscripción #${id}`;

  draw.sections.forEach(({ slots }, roundIndex) => {
    slots.forEach((slot, matchIndex) => {
      const bye = slot.kind === "bye";
      const winner = bye
        ? swissSlotIds(slot)[0]
        : results.get(swissResultKey(roundIndex, matchIndex))?.winnerId;
      const position = winner === undefined ? undefined : standings.get(winner);
      if (position) {
        position.points += 1;
        if (!bye) position.wins += 1;
      }
    });
  });
  const ranking = [...standings.values()].sort((a, b) => b.points - a.points);
  const placeByPoints = new Map<number, number>();
  for (const [index, entry] of ranking.entries()) {
    if (!placeByPoints.has(entry.points)) {
      placeByPoints.set(entry.points, index + 1);
    }
  }
  const canFinish = finish && isSwissComplete(draw, roundLimit);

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
              <th scope="col">Pts.</th>
            </tr>
          </thead>
          <tbody>
            {ranking.map(({ id, name, wins, points }) => (
              <tr key={id}>
                <td>{placeByPoints.get(points)}</td>
                <th scope="row">{name}</th>
                <td>{wins}</td>
                <td>
                  <strong>{points}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canFinish && <TournamentFinishAction {...finish} />}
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
                      return (
                        <li key={matchIndex}>
                          <div className="match-duel">
                            <span>{nameOf(left)}</span>
                            <span className="match-versus">
                              {result?.score?.join(" - ") ?? "vs."}
                            </span>
                            <span>{nameOf(right)}</span>
                          </div>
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
                                    matchLabel,
                                  })
                                }
                              >
                                {result
                                  ? "Deshacer resultado"
                                  : "Cargar marcador"}
                              </button>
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
    </>
  );
}
