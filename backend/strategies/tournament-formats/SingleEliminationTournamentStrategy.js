import {
  isPowerOfTwo,
  MIN_PARTICIPANTS_BY_FORMAT,
} from "../../../shared/tournament-format-rules.js";
import TournamentFormatStrategy from "./TournamentFormatStrategy.js";
import { pairFirstRound } from "./pair-first-round.js";

export const SINGLE_ELIMINATION_MIN_PARTICIPANTS =
  MIN_PARTICIPANTS_BY_FORMAT.single_elimination;
export { isPowerOfTwo };

export default class SingleEliminationTournamentStrategy extends TournamentFormatStrategy {
  constructor() {
    super("single_elimination");
  }

  validate(tournament) {
    if (!isPowerOfTwo(tournament.maxParticipants)) {
      return [
        {
          path: ["maxParticipants"],
          message:
            "La eliminacion simple necesita un cupo que sea potencia de 2 (2, 4, 8, 16...)",
        },
      ];
    }

    return [];
  }

  initialDraw(tournament, teamIds) {
    const bracketSize = 2 ** Math.ceil(Math.log2(teamIds.length));
    return {
      sections: [
        {
          title: "Primera ronda de eliminación",
          slots: pairFirstRound(teamIds, {
            byeCount: bracketSize - teamIds.length,
          }),
        },
      ],
    };
  }
}
