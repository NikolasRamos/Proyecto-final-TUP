import { freeForAllWinner } from "../../shared/free-for-all.js";
import { gauntletStepsFromDraw } from "../../shared/gauntlet-ladder.js";
import { knockoutRoundsFromDraw } from "../../shared/knockout-bracket.js";
import {
  compareLeagueStandings,
  isLeagueComplete,
  leagueScoresByMatch,
  leagueStandings,
} from "../../shared/league-results.js";
import { isSwissComplete } from "../../shared/swiss-results.js";
import {
  findSwissTieBreak,
  swissStandingGroups,
} from "../../shared/swiss-standings.js";
import Team from "../models/Team.js";
import Tournament from "../models/Tournament.js";
import TournamentIndividualRegistration from "../models/TournamentIndividualRegistration.js";
import TournamentInitialDraw from "../models/TournamentInitialDraw.js";
import TournamentRegistration from "../models/TournamentRegistration.js";
import TournamentRegistrationMember from "../models/TournamentRegistrationMember.js";
import { withLeagueFixture } from "../strategies/tournament-formats/league-fixture.js";
import { getUserNamesByIds } from "./user-names.service.js";

const nameOrder = new Intl.Collator("es-AR", { sensitivity: "base" });

function searchText(value) {
  return value
    .toLocaleLowerCase("es-AR")
    .normalize("NFD")
    .replace(/[\u0300-\u0301\u0308]/gu, "");
}

function finalWinnerIds(tournament, draw) {
  if (draw?.format !== tournament.modality) return [];

  switch (draw.format) {
    case "league": {
      const { sections, leagueResults, teams, participants } =
        withLeagueFixture(draw);
      if (!isLeagueComplete(sections, leagueResults)) return [];
      const standings = leagueStandings(
        teams ?? participants,
        sections,
        leagueScoresByMatch(leagueResults),
      );
      return standings
        .filter((entry) => compareLeagueStandings(entry, standings[0]) === 0)
        .map(({ id }) => id);
    }
    case "swiss": {
      if (!isSwissComplete(draw, tournament.swissRounds)) return [];
      const [first] = swissStandingGroups(draw, true);
      if (!first) return [];
      const tieBreak = findSwissTieBreak(first, draw.swissTieBreaks);
      return tieBreak
        ? [tieBreak.order[0]]
        : first.entrants.map(({ id }) => id);
    }
    case "single_elimination":
    case "groups_playoff": {
      const winner = knockoutRoundsFromDraw(draw).at(-1)?.[0]?.result?.winnerId;
      return winner == null ? [] : [winner];
    }
    case "gauntlet": {
      const winner = gauntletStepsFromDraw(draw).at(-1)?.result?.winnerId;
      return winner == null ? [] : [winner];
    }
    case "free_for_all": {
      const winner = freeForAllWinner(draw.sections, draw.freeForAllResult);
      return winner == null ? [] : [winner];
    }
    default:
      return [];
  }
}

async function listTournamentChampions(isTeamTournament) {
  const tournaments = await Tournament.findAll({
    attributes: ["id", "modality", "swissRounds"],
    where: { status: "finished", isTeamTournament, isArchived: false },
    raw: true,
  });
  if (tournaments.length === 0) return [];

  const draws = await TournamentInitialDraw.findAll({
    attributes: ["tournamentId", "draw"],
    where: { tournamentId: tournaments.map(({ id }) => id) },
    raw: true,
  });
  const drawByTournament = new Map(
    draws.map(({ tournamentId, draw }) => [tournamentId, draw]),
  );

  return tournaments.flatMap((tournament) =>
    finalWinnerIds(tournament, drawByTournament.get(tournament.id)).map(
      (id) => ({
        id,
        tournamentId: tournament.id,
      }),
    ),
  );
}

async function listIndividualChampions(champions) {
  const registrations = await TournamentIndividualRegistration.findAll({
    attributes: ["id", "userId", "tournamentId"],
    where: { id: champions.map(({ id }) => id), status: "registered" },
    raw: true,
  });
  const registeredById = new Map(
    registrations.map((entry) => [entry.id, entry]),
  );

  return champions.flatMap(({ id, tournamentId }) => {
    const registration = registeredById.get(id);
    return registration?.tournamentId === tournamentId
      ? [{ id: registration.userId, tournamentId }]
      : [];
  });
}

async function listChampionRosterMembers(champions) {
  const championshipKeys = new Set(
    champions.map(({ id, tournamentId }) => `${tournamentId}:${id}`),
  );
  const registrations = await TournamentRegistration.findAll({
    attributes: ["id", "teamId", "tournamentId"],
    where: {
      tournamentId: [
        ...new Set(champions.map(({ tournamentId }) => tournamentId)),
      ],
      teamId: [...new Set(champions.map(({ id }) => id))],
      status: "registered",
    },
    raw: true,
  });
  const tournamentsByRegistration = new Map(
    registrations
      .filter(({ tournamentId, teamId }) =>
        championshipKeys.has(`${tournamentId}:${teamId}`),
      )
      .map(({ id, tournamentId }) => [id, tournamentId]),
  );
  if (tournamentsByRegistration.size === 0) return [];

  const members = await TournamentRegistrationMember.findAll({
    attributes: ["registrationId", "userId"],
    where: { registrationId: [...tournamentsByRegistration.keys()] },
    raw: true,
  });
  return members.map(({ registrationId, userId }) => ({
    id: userId,
    tournamentId: tournamentsByRegistration.get(registrationId),
  }));
}

async function getTeamNames(ids) {
  const teams = await Team.findAll({
    attributes: ["id", "name"],
    where: { id: ids },
    raw: true,
  });
  return new Map(teams.map(({ id, name }) => [id, name]));
}

export async function listRanking({ category, search, page, limit }) {
  const champions = await listTournamentChampions(category !== "players");
  let titleHolders = champions;
  if (champions.length > 0 && category === "players") {
    titleHolders = await listIndividualChampions(champions);
  }
  if (champions.length > 0 && category === "team-players") {
    titleHolders = await listChampionRosterMembers(champions);
  }

  const tournamentsByHolder = new Map();
  for (const { id, tournamentId } of titleHolders) {
    if (!tournamentsByHolder.has(id)) tournamentsByHolder.set(id, new Set());
    tournamentsByHolder.get(id).add(tournamentId);
  }
  const ids = [...tournamentsByHolder.keys()];
  const names =
    category === "teams" && ids.length > 0
      ? await getTeamNames(ids)
      : await getUserNamesByIds(ids);
  const standings = [...names]
    .map(([id, name]) => ({
      id,
      name,
      titles: tournamentsByHolder.get(id).size,
    }))
    .sort(
      (a, b) =>
        b.titles - a.titles || nameOrder.compare(a.name, b.name) || a.id - b.id,
    );

  let rank = 0;
  const query = searchText(search);
  const matches = standings
    .map((entry, index) => {
      if (entry.titles !== standings[index - 1]?.titles) rank = index + 1;
      return { ...entry, rank };
    })
    .filter(({ name }) => searchText(name).includes(query));
  const offset = (page - 1) * limit;
  return {
    data: matches.slice(offset, offset + limit),
    pagination: {
      page,
      limit,
      total: matches.length,
      totalPages: Math.ceil(matches.length / limit),
    },
  };
}
