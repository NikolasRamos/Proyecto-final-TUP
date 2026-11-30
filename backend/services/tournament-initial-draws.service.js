import { randomInt } from "node:crypto";

import { MIN_PARTICIPANTS_BY_FORMAT } from "../../shared/tournament-format-rules.js";
import Team from "../models/Team.js";
import TournamentInitialDraw from "../models/TournamentInitialDraw.js";
import TournamentRegistration from "../models/TournamentRegistration.js";
import { withGroupFixtures } from "../strategies/tournament-formats/groups-playoff-fixtures.js";
import { withLeagueFixture } from "../strategies/tournament-formats/league-fixture.js";
import { getTournamentFormatStrategy } from "../strategies/tournament-formats/tournament-format-strategy.registry.js";
import { listActiveIndividualRegistrations } from "./individual-registrations.service.js";

function shuffle(entries) {
  for (let index = entries.length - 1; index > 0; index -= 1) {
    const other = randomInt(index + 1);
    [entries[index], entries[other]] = [entries[other], entries[index]];
  }
}

export async function getTournamentInitialDraw(tournamentId, transaction) {
  const saved = await TournamentInitialDraw.findByPk(tournamentId, {
    transaction,
  });
  return saved
    ? {
        ...withGroupFixtures(withLeagueFixture(saved.draw)),
        createdAt: saved.createdAt,
      }
    : null;
}

async function listRegisteredTeams(tournamentId, transaction) {
  const registrations = await TournamentRegistration.findAll({
    attributes: ["teamId"],
    where: { tournamentId, status: "registered" },
    transaction,
    raw: true,
  });
  if (registrations.length === 0) return [];
  return Team.findAll({
    attributes: ["id", "name"],
    where: { id: registrations.map(({ teamId }) => teamId) },
    transaction,
    raw: true,
  });
}

export async function saveTournamentInitialDraw(tournament, transaction) {
  const strategy = getTournamentFormatStrategy(tournament.modality);
  if (!strategy) return { error: "El formato no admite un sorteo inicial" };

  const [configurationIssue] = strategy.validate(tournament);
  if (configurationIssue) return { error: configurationIssue.message };

  const { id: tournamentId, isTeamTournament, modality: format } = tournament;
  const entries = isTeamTournament
    ? await listRegisteredTeams(tournamentId, transaction)
    : (await listActiveIndividualRegistrations(tournamentId, transaction)).map(
        ({ id, name }) => ({ id, name }),
      );
  const minimum = MIN_PARTICIPANTS_BY_FORMAT[format];
  const entrantLabel = isTeamTournament
    ? "equipos inscritos"
    : "participantes inscritos";

  if (entries.length < minimum) {
    return {
      error: `Este formato necesita al menos ${minimum} ${entrantLabel}. Hay ${entries.length}`,
    };
  }
  if (entries.length > tournament.maxParticipants) {
    return {
      error: `La cantidad de ${entrantLabel} supera el cupo del torneo`,
    };
  }

  shuffle(entries);

  const result = strategy.initialDraw(
    tournament,
    entries.map(({ id }) => id),
  );
  if (result.error) return result;

  const draw = isTeamTournament
    ? { format, teams: entries, sections: result.sections }
    : {
        format,
        participants: entries,
        sections: result.sections.map(({ title, slots }) => ({
          title,
          slots: slots.map(({ kind, teamIds }) => ({
            kind,
            participantIds: teamIds,
          })),
        })),
      };

  await TournamentInitialDraw.create({ tournamentId, draw }, { transaction });
  return { saved: true };
}
