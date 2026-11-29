import TournamentInitialDraw from "../models/TournamentInitialDraw.js";
import { withLeagueFixture } from "../strategies/tournament-formats/league-fixture.js";
import { withLockedTournament } from "./tournament-transaction.js";

function scoresMatch(left, right) {
  if (left === null || right === null) return left === right;
  return left[0] === right[0] && left[1] === right[1];
}

export function setLeagueResult(id, decision) {
  return withLockedTournament(id, async (tournament, transaction) => {
    if (
      tournament.modality !== "league" ||
      tournament.status !== "in_progress"
    ) {
      return {
        outcome: "conflict",
        message: "Solo se pueden modificar resultados de una liga en curso",
      };
    }

    const saved = await TournamentInitialDraw.findByPk(id, { transaction });
    if (saved?.draw.format !== "league") {
      return {
        outcome: "conflict",
        message: "La liga todavía no tiene un fixture guardado",
      };
    }

    const draw = withLeagueFixture(saved.draw);
    const { roundIndex, matchIndex, score, expectedScore } = decision;
    const slot = draw.sections[roundIndex]?.slots[matchIndex];
    if (!slot) return { outcome: "match_not_found" };
    if (slot.kind !== "match") {
      return {
        outcome: "conflict",
        message: "Una fecha libre no tiene resultado",
      };
    }

    const results = draw.leagueResults ?? [];
    const sameMatch = (result) =>
      result.roundIndex === roundIndex && result.matchIndex === matchIndex;
    const currentScore = results.find(sameMatch)?.score ?? null;

    if (scoresMatch(currentScore, score)) {
      return {
        outcome: "updated",
        data: { ...draw, createdAt: saved.createdAt },
      };
    }
    if (!scoresMatch(currentScore, expectedScore)) {
      return {
        outcome: "conflict",
        message: "El marcador cambió. Recargá el tablero antes de modificarlo",
      };
    }

    const leagueResults = results.filter((result) => !sameMatch(result));
    if (score !== null) leagueResults.push({ roundIndex, matchIndex, score });

    const updatedDraw = { ...draw, leagueResults };
    await saved.update({ draw: updatedDraw }, { transaction });
    return {
      outcome: "updated",
      data: { ...updatedDraw, createdAt: saved.createdAt },
    };
  });
}
