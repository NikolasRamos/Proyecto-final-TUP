import type { CSSProperties, ReactNode } from "react";

import type { TournamentInitialDraw } from "../api/matches.api";
import type { Tournament } from "../types/tournament";
import "./TournamentMatchBoard.css";

type Entrant = { id: number; name: string };
type Slot = { kind: "match" | "bye" | "group" | "queue"; entrants: Entrant[] };
type BoardSettings = Pick<Tournament, "playoffSpots" | "swissRounds">;

function EntrantTable({
  entrants,
  caption,
  teamTournament,
  league = false,
}: {
  entrants: Entrant[];
  caption: string;
  teamTournament: boolean;
  league?: boolean;
}) {
  return (
    <div className="match-table-wrap">
      <table className="match-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{teamTournament ? "Equipo" : "Participante"}</th>
            {league && (
              <>
                <th scope="col">
                  <abbr title="Partidas jugadas">PJ</abbr>
                </th>
                <th scope="col">Pts.</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {entrants.map(({ id, name }) => (
            <tr key={id}>
              <th scope="row">{name}</th>
              {league && (
                <>
                  <td>0</td>
                  <td>0</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Duel({ left, right }: { left: string; right: string }) {
  return (
    <div className="match-duel">
      <span>{left}</span>
      <span className="match-versus">vs.</span>
      <span>{right}</span>
    </div>
  );
}

function FixtureList({ slots }: { slots: Slot[] }) {
  return (
    <ul className="match-fixtures">
      {slots.map(({ kind, entrants }) => (
        <li key={entrants.map(({ id }) => id).join("-")}>
          {kind === "bye" ? (
            <div className="match-free">
              <strong>{entrants[0]?.name}</strong>
              <span className="match-tag">Libre</span>
            </div>
          ) : (
            <Duel
              left={entrants[0]?.name ?? "Por definir"}
              right={entrants[1]?.name ?? "Por definir"}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

type BracketName = { label: string; pending?: true };
type BracketMatch = { left: BracketName; right?: BracketName };

function RoundScroll({
  label,
  multiple,
  children,
}: {
  label: string;
  multiple: boolean;
  children: ReactNode;
}) {
  return (
    <>
      {multiple && (
        <p className="match-scroll-hint">Deslizá para ver más rondas.</p>
      )}
      <div
        className="match-scroll"
        role="region"
        aria-label={label}
        tabIndex={0}
      >
        {children}
      </div>
    </>
  );
}

function roundTitle(matches: number) {
  const roundNames: Record<number, string> = {
    1: "Final",
    2: "Semifinales",
    4: "Cuartos de final",
    8: "Octavos de final",
  };
  return roundNames[matches] ?? `Ronda de ${matches * 2}`;
}

function Bracket({ firstRound }: { firstRound: BracketMatch[] }) {
  if (!firstRound.length) return null;
  const rounds = [firstRound];
  let current = firstRound;
  while (current.length > 1) {
    const winners = current.map(({ left, right }, index): BracketName =>
      right
        ? {
            label: `Ganador del cruce ${index + 1}`,
            pending: true,
          }
        : left,
    );
    current = Array.from(
      { length: Math.ceil(winners.length / 2) },
      (_, index) => ({
        left: winners[index * 2],
        right: winners[index * 2 + 1],
      }),
    );
    rounds.push(current);
  }

  return (
    <RoundScroll label="Llave eliminatoria" multiple={rounds.length > 1}>
      <div
        className="match-bracket"
        style={{ "--bracket-rows": firstRound.length } as CSSProperties}
      >
        {rounds.map((round, index) => (
          <section className="match-bracket-round" key={index}>
            <h4>{roundTitle(round.length)}</h4>
            <ol className="match-bracket-slots">
              {round.map(({ left, right }, matchIndex) => (
                <li
                  className="match-bracket-slot"
                  key={matchIndex}
                  style={{ gridRow: `span ${2 ** index}` }}
                >
                  <div className="match-bracket-card">
                    {round.length > 1 && (
                      <span className="match-bracket-label">
                        Cruce {matchIndex + 1}
                      </span>
                    )}
                    <span
                      className={left.pending ? "match-pending" : undefined}
                    >
                      {left.label}
                    </span>
                    {right ? (
                      <span
                        className={right.pending ? "match-pending" : undefined}
                      >
                        {right.label}
                      </span>
                    ) : (
                      <span className="match-tag">Pasa de ronda</span>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </RoundScroll>
  );
}

function SwissBoard({
  firstRound,
  rounds,
}: {
  firstRound: Slot[];
  rounds: number;
}) {
  const followingRounds = Array.from(
    { length: rounds - 1 },
    (_, index) => index + 2,
  );
  return (
    <RoundScroll label="Rondas del torneo Suizo" multiple={rounds > 1}>
      <div className="match-swiss">
        <section className="match-swiss-round match-swiss-start">
          <h3>Ronda 1</h3>
          <span className="match-tag match-tag-accent">0–0 · Inicio</span>
          <FixtureList slots={firstRound} />
        </section>
        {followingRounds.map((round) => (
          <section className="match-swiss-round" key={round}>
            <h3>Ronda {round}</h3>
            <div className="match-waiting">
              <strong>Cruces por definir</strong>
              <p>Se empareja según los resultados de la ronda anterior.</p>
            </div>
          </section>
        ))}
      </div>
    </RoundScroll>
  );
}

function GauntletBoard({ slots }: { slots: Slot[] }) {
  const duel = slots.find(({ kind }) => kind === "match")?.entrants ?? [];
  const queue = slots.find(({ kind }) => kind === "queue")?.entrants ?? [];
  return (
    <ol className="match-gauntlet" aria-label="Escalera de desafíos">
      <li className="match-gauntlet-step match-gauntlet-start">
        <h3>Duelo inicial</h3>
        <Duel
          left={duel[0]?.name ?? "Por definir"}
          right={duel[1]?.name ?? "Por definir"}
        />
      </li>
      {queue.map(({ id, name }, index) => (
        <li
          className="match-gauntlet-step"
          key={id}
          style={{ "--step": Math.min(index + 1, 6) } as CSSProperties}
        >
          <h3>Desafío {index + 2}</h3>
          <Duel left="Ganador del duelo anterior" right={name} />
        </li>
      ))}
    </ol>
  );
}

export default function TournamentMatchBoard({
  draw,
  settings,
}: {
  draw: TournamentInitialDraw;
  settings: BoardSettings;
}) {
  const teamTournament = "teams" in draw;
  const entrants = teamTournament ? draw.teams : draw.participants;
  const entrantsById = new Map(
    entrants.map((entrant) => [entrant.id, entrant]),
  );
  const sections = draw.sections.map(({ title, slots }) => ({
    title,
    slots: slots.map((slot): Slot => ({
      kind: slot.kind,
      entrants: ("teamIds" in slot ? slot.teamIds : slot.participantIds).map(
        (id) => entrantsById.get(id) ?? { id, name: `Inscripción #${id}` },
      ),
    })),
  }));
  const firstRound = sections[0]?.slots ?? [];
  const firstTitle = sections[0]?.title;

  switch (draw.format) {
    case "league":
      return (
        <div className="match-league">
          <EntrantTable
            entrants={entrants}
            caption="Tabla inicial"
            teamTournament={teamTournament}
            league
          />
          <section className="match-panel">
            <h3>{firstTitle ?? "Fecha 1"}</h3>
            <FixtureList slots={firstRound} />
          </section>
        </div>
      );
    case "single_elimination":
      return (
        <section className="match-panel">
          <h3>Llave de eliminación</h3>
          <Bracket
            firstRound={firstRound.map(({ kind, entrants }) => ({
              left: { label: entrants[0]?.name ?? "Por definir" },
              right:
                kind === "bye"
                  ? undefined
                  : { label: entrants[1]?.name ?? "Por definir" },
            }))}
          />
        </section>
      );
    case "groups_playoff": {
      const spots = settings.playoffSpots ?? 0;
      const qualifier: BracketName = { label: "Por clasificar", pending: true };
      return (
        <div className="match-groups-playoff">
          <section>
            <h3>Fase de grupos</h3>
            <div className="match-groups">
              {sections.map(({ title, slots }) => (
                <EntrantTable
                  key={title}
                  entrants={slots.flatMap(({ entrants }) => entrants)}
                  caption={title}
                  teamTournament={teamTournament}
                />
              ))}
            </div>
          </section>
          <section className="match-panel">
            <h3>Llave de playoff</h3>
            <p className="match-note">
              La llave se completa después de la fase de grupos.
            </p>
            {spots > 1 && spots <= entrants.length && (
              <Bracket
                firstRound={Array.from({ length: spots / 2 }, () => ({
                  left: qualifier,
                  right: qualifier,
                }))}
              />
            )}
          </section>
        </div>
      );
    }
    case "swiss":
      return (
        <SwissBoard
          firstRound={firstRound}
          rounds={Math.max(
            1,
            Math.min(settings.swissRounds ?? 1, entrants.length - 1),
          )}
        />
      );
    case "free_for_all":
      return (
        <section className="match-free-for-all">
          <div className="match-panel match-ffa-intro">
            <h3>Partida única</h3>
            <p>Todos los inscritos compiten en el mismo enfrentamiento.</p>
          </div>
          <EntrantTable
            entrants={firstRound[0]?.entrants ?? entrants}
            caption={
              teamTournament ? "Equipos en partida" : "Participantes en partida"
            }
            teamTournament={teamTournament}
          />
        </section>
      );
    case "gauntlet":
      return <GauntletBoard slots={firstRound} />;
  }
}
