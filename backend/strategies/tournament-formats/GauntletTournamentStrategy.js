import { MIN_PARTICIPANTS_BY_FORMAT } from "../../../shared/tournament-format-rules.js";
import TournamentFormatStrategy from "./TournamentFormatStrategy.js";

export const GAUNTLET_MIN_PARTICIPANTS = MIN_PARTICIPANTS_BY_FORMAT.gauntlet;

export default class GauntletTournamentStrategy extends TournamentFormatStrategy {
  constructor() {
    super("gauntlet");
  }

  validate(tournament) {
    if (tournament.maxParticipants < GAUNTLET_MIN_PARTICIPANTS) {
      return [
        {
          path: ["maxParticipants"],
          message: `Un torneo Gauntlet necesita al menos ${GAUNTLET_MIN_PARTICIPANTS} participantes`,
        },
      ];
    }

    return [];
  }

  initialDraw(tournament, teamIds) {
    const slots = [{ kind: "match", teamIds: teamIds.slice(0, 2) }];
    if (teamIds.length > 2) {
      slots.push({ kind: "queue", teamIds: teamIds.slice(2) });
    }
    return { sections: [{ title: "Primer duelo", slots }] };
  }
}
