import { Link } from "react-router";

import {
  gauntletStepLabel,
  gauntletStepsFromDraw,
} from "../../../shared/gauntlet-ladder.ts";
import { groupTitle } from "../../../shared/groups-playoff.ts";
import { knockoutRoundsFromDraw } from "../../../shared/knockout-bracket.ts";
import {
  fixtureSlotIds,
  leagueMatchKey,
  leagueScoresByMatch,
} from "../../../shared/league-results.ts";
import { leagueCalendar } from "../../../shared/league-schedule.ts";
import {
  swissResultKey,
  swissResultsByKey,
} from "../../../shared/swiss-results.ts";
import type { TournamentInitialDraw } from "../api/matches.api";
import {
  TOURNAMENT_MODALITY_LABELS,
  type Tournament,
} from "../types/tournament";
import "./TournamentDetailHero.css";

const compactDate = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "medium",
  timeZone: "UTC",
});

function TournamentDate({ value }: { value: string }) {
  return (
    <time dateTime={value}>
      {compactDate.format(new Date(`${value}T00:00:00Z`))}
    </time>
  );
}

function DrawPreview({ draw }: { draw: TournamentInitialDraw }) {
  const entrants = "teams" in draw ? draw.teams : draw.participants;
  const names = new Map(entrants.map(({ id, name }) => [id, name]));
  const nameOf = (id: number | null) =>
    id === null ? "Por definir" : (names.get(id) ?? `Inscripción #${id}`);

  if (
    draw.format === "single_elimination" ||
    (draw.format === "groups_playoff" && draw.playoffSections)
  ) {
    const rounds = knockoutRoundsFromDraw(draw);
    if (!rounds.length) return <p>El sorteo no tiene cruces.</p>;

    const pendingRound = rounds.findIndex((round) =>
      round.some(({ winnerId }) => winnerId === null),
    );
    const roundIndex =
      pendingRound === -1 || pendingRound === rounds.length - 1
        ? Math.max(0, rounds.length - 2)
        : pendingRound;
    const currentRound = rounds[roundIndex];
    const pendingMatch = currentRound.findIndex(
      ({ winnerId }) => winnerId === null,
    );
    const pairIndex = Math.floor(Math.max(0, pendingMatch) / 2);

    return (
      <div className="draw-preview-bracket">
        {rounds.slice(roundIndex, roundIndex + 2).map((round, index) => {
          const start = index === 0 ? pairIndex * 2 : pairIndex;
          return (
            <div className="draw-preview-column" key={roundIndex + index}>
              <span className="draw-preview-label">
                {round.length === 1
                  ? "Final"
                  : round.length === 2
                    ? "Semifinales"
                    : `Ronda ${roundIndex + index + 1}`}
              </span>
              {round
                .slice(start, start + (index === 0 ? 2 : 1))
                .map((match, matchIndex) => (
                  <ul className="draw-preview-card" key={start + matchIndex}>
                    {match.entrants.map((id, seat) => (
                      <li
                        key={seat}
                        data-winner={id !== null && id === match.winnerId}
                      >
                        {match.bye && seat === 1 ? "Pase libre" : nameOf(id)}
                        {match.result?.score &&
                          ` · ${match.result.score[seat]}`}
                      </li>
                    ))}
                  </ul>
                ))}
            </div>
          );
        })}
      </div>
    );
  }

  if (draw.format === "gauntlet") {
    const steps = gauntletStepsFromDraw(draw);
    const pending = steps.findIndex(({ result }) => !result);
    const index = pending === -1 ? steps.length - 1 : pending;
    const step = steps[index];
    if (!step) return <p>El sorteo no tiene duelos.</p>;
    return (
      <div className="draw-preview-columns">
        <div className="draw-preview-column">
          <span className="draw-preview-label">{gauntletStepLabel(index)}</span>
          <ul className="draw-preview-card">
            {step.entrants.map((id, seat) => (
              <li
                key={seat}
                data-winner={id !== null && id === step.result?.winnerId}
              >
                {nameOf(id)}
                {step.result?.score && ` · ${step.result.score[seat]}`}
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  if (draw.format === "league") {
    const scores = leagueScoresByMatch(draw.leagueResults);
    const dates = leagueCalendar(draw.sections, draw.leagueSchedule);
    const date =
      dates.find(({ matches }) =>
        matches.some(
          ({ roundIndex, matchIndex }) =>
            !scores.has(leagueMatchKey(roundIndex, matchIndex)),
        ),
      ) ?? dates.at(-1);
    if (!date) return <p>La liga todavía no tiene cruces.</p>;

    return (
      <div className="draw-preview-columns">
        <div className="draw-preview-column">
          <span className="draw-preview-label">{date.title}</span>
          {date.matches.slice(0, 2).map(({ slot, roundIndex, matchIndex }) => {
            const key = leagueMatchKey(roundIndex, matchIndex);
            const score = scores.get(key);
            return (
              <ul className="draw-preview-card" key={key}>
                {fixtureSlotIds(slot).map((id, seat) => (
                  <li key={id}>
                    {nameOf(id)}
                    {score ? ` · ${score[seat]}` : ""}
                  </li>
                ))}
              </ul>
            );
          })}
        </div>
      </div>
    );
  }

  const swissScores =
    draw.format === "swiss" ? swissResultsByKey(draw.results) : undefined;
  const previewRound =
    draw.format === "swiss" ? Math.max(0, draw.sections.length - 1) : 0;
  const columns =
    draw.format === "groups_playoff"
      ? draw.sections.slice(0, 2)
      : draw.sections.slice(previewRound, previewRound + 1);

  return (
    <div className="draw-preview-columns">
      {columns.map(({ title, slots }, columnIndex) => (
        <div className="draw-preview-column" key={columnIndex}>
          <span className="draw-preview-label">
            {draw.format === "groups_playoff" ? groupTitle(columnIndex) : title}
          </span>
          {slots
            .map((slot, index) => ({ slot, index }))
            .slice(0, 2)
            .map(({ slot, index }) => {
              const ids =
                "teamIds" in slot ? slot.teamIds : slot.participantIds;
              const score = swissScores?.get(
                swissResultKey(previewRound, index),
              )?.score;
              return (
                <ul className="draw-preview-card" key={index}>
                  {slot.kind === "queue" && (
                    <li className="draw-preview-caption">Próximos desafíos</li>
                  )}
                  {ids.slice(0, 3).map((id, seat) => (
                    <li key={id}>
                      {nameOf(id)}
                      {score ? ` · ${score[seat]}` : ""}
                    </li>
                  ))}
                  {slot.kind === "bye" && <li>Pase libre</li>}
                  {ids.length > 3 && <li>+{ids.length - 3}</li>}
                </ul>
              );
            })}
        </div>
      ))}
    </div>
  );
}

export default function TournamentDetailHero({
  tournament,
  statusLabel,
  preview,
}: {
  tournament: Tournament;
  statusLabel: string;
  preview: TournamentInitialDraw | string;
}) {
  const { id, name, status, description, modality, isTeamTournament } =
    tournament;

  return (
    <Link
      className="tournament-detail-hero"
      to={`/tournaments/${id}/matches`}
      aria-label={`Ver tablero de partidas de ${name}`}
    >
      <div className="tournament-hero-top">
        <div className="tournament-hero-title">
          <h1>{name}</h1>
          <span className="tournament-hero-status">{statusLabel}</span>
        </div>
        <p className="tournament-hero-dates">
          {status === "open" ? (
            <>
              Inscripciones hasta el{" "}
              <TournamentDate value={tournament.registrationDeadline} />
            </>
          ) : (
            <>
              <TournamentDate value={tournament.startDate} />
              {" - "}
              <TournamentDate value={tournament.endDate} />
            </>
          )}
        </p>
      </div>
      <div
        className="tournament-hero-preview"
        aria-hidden={typeof preview !== "string"}
      >
        {typeof preview === "string" ? (
          <p>{preview}</p>
        ) : (
          <DrawPreview draw={preview} />
        )}
      </div>
      <div className="tournament-hero-bottom">
        {description && (
          <p className="tournament-hero-description">“{description}”</p>
        )}
        <strong className="tournament-hero-format">
          <span>{TOURNAMENT_MODALITY_LABELS[modality]}</span>
          {" - "}
          <span>{isTeamTournament ? "Por equipos" : "Individual"}</span>
        </strong>
      </div>
    </Link>
  );
}
