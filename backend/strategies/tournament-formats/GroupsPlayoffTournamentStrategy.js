import { groupTitle } from "../../../shared/groups-playoff.js";
import {
  getGroupsPlayoffCapacity,
  validateGroupsPlayoffConfiguration,
} from "../../../shared/tournament-format-rules.js";
import TournamentFormatStrategy from "./TournamentFormatStrategy.js";

const CONFIGURATION_FIELDS = [
  ["playoffSpots", "Debe indicar la cantidad de lugares del playoff"],
  ["groupCount", "Debe indicar la cantidad de grupos"],
  [
    "maxParticipantsPerGroup",
    "Debe indicar el maximo de participantes por grupo",
  ],
];

export default class GroupsPlayoffTournamentStrategy extends TournamentFormatStrategy {
  constructor() {
    super("groups_playoff");
  }

  validate(tournament) {
    const issues = CONFIGURATION_FIELDS.filter(
      ([field]) =>
        tournament[field] === null || tournament[field] === undefined,
    ).map(([field, message]) => ({ path: [field], message }));

    if (issues.length > 0) {
      return issues;
    }

    issues.push(
      ...validateGroupsPlayoffConfiguration(tournament).map(
        ({ field, message }) => ({
          path: [field],
          message,
        }),
      ),
    );

    const expectedMaxParticipants = getGroupsPlayoffCapacity(
      tournament.groupCount,
      tournament.maxParticipantsPerGroup,
    );
    if (
      Number.isInteger(expectedMaxParticipants) &&
      tournament.maxParticipants !== expectedMaxParticipants
    ) {
      issues.push({
        path: ["maxParticipants"],
        message: `El cupo maximo debe ser ${expectedMaxParticipants} segun la configuracion de grupos`,
      });
    }

    return issues;
  }

  initialDraw(tournament, teamIds) {
    const { groupCount, playoffSpots } = tournament;
    if (teamIds.length < playoffSpots) {
      const entrants =
        tournament.isTeamTournament === false
          ? "participantes inscritos"
          : "equipos inscritos";
      return {
        error: `Se necesitan ${playoffSpots} ${entrants} para cubrir los lugares del playoff`,
      };
    }

    const groups = Array.from({ length: groupCount }, () => []);
    teamIds.forEach((id, index) => groups[index % groupCount].push(id));
    return {
      sections: groups.map((group, index) => ({
        title: groupTitle(index),
        slots: [{ kind: "group", teamIds: group }],
      })),
    };
  }
}
