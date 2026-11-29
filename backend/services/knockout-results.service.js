import {
  canUndoKnockoutResult,
  knockoutRoundsFromDraw,
  knockoutScoreWinner,
} from "../../shared/knockout-bracket.js";
import TournamentInitialDraw from "../models/TournamentInitialDraw.js";
import { withLockedTournament } from "./tournament-transaction.js";

function conflict(message) {
  return { outcome: "conflict", message };
}

export function setKnockoutResult(id, decision) {
  return withLockedTournament(id, async (tournament, transaction) => {
    if (
      tournament.status !== "in_progress" ||
      tournament.modality !== "single_elimination"
    ) {
      return conflict(
        "Solo se registran ganadores de Eliminación simple mientras el torneo está en curso",
      );
    }

    const saved = await TournamentInitialDraw.findByPk(id, { transaction });
    if (!saved || saved.draw.format !== "single_elimination") {
      return conflict("El torneo todavía no tiene una llave guardada");
    }

    const {
      roundIndex,
      matchIndex,
      winnerId,
      expectedWinnerId,
      entrantIds,
      score,
      tieBreakReason,
    } = decision;
    const results = saved.draw.results ?? [];
    const rounds = knockoutRoundsFromDraw(saved.draw);
    const match = rounds[roundIndex]?.[matchIndex];
    if (!match) return { outcome: "match_not_found" };
    if (match.bye || match.entrants.includes(null))
      return conflict("El cruce todavía no admite un resultado");

    if (
      !match.entrants.every(
        (entrantId, index) => entrantId === entrantIds[index],
      )
    ) {
      return conflict(
        "Los participantes del cruce cambiaron. Volvé a revisar el tablero",
      );
    }
    if (winnerId !== null && !match.entrants.includes(winnerId))
      return conflict("El ganador debe participar en ese cruce");

    if (winnerId !== null) {
      const scoreWinner = knockoutScoreWinner(entrantIds, score);
      if (scoreWinner === null && !tieBreakReason) {
        return {
          outcome: "invalid_score",
          message: "Explicá cómo se resolvió el empate",
        };
      }
      if (
        scoreWinner !== null &&
        (scoreWinner !== winnerId || tieBreakReason)
      ) {
        return {
          outcome: "invalid_score",
          message:
            "El ganador debe ser quien obtuvo más puntos. El motivo se usa para desempates",
        };
      }
    }

    const previousScore = match.result?.score;
    if (
      winnerId === match.winnerId &&
      score?.[0] === previousScore?.[0] &&
      score?.[1] === previousScore?.[1] &&
      tieBreakReason === match.result?.tieBreakReason
    )
      return {
        outcome: "updated",
        data: { ...saved.draw, createdAt: saved.createdAt },
      };
    if (expectedWinnerId !== match.winnerId)
      return conflict("El resultado cambió. Volvé a revisar el tablero");

    if (
      winnerId === null &&
      !canUndoKnockoutResult(rounds, roundIndex, matchIndex)
    ) {
      return conflict("Deshacé primero el resultado del cruce siguiente");
    }
    if (winnerId !== null && match.winnerId !== null)
      return conflict("Deshacé el resultado antes de cargar otro marcador");

    const updatedResults = results.filter(
      (result) =>
        result.roundIndex !== roundIndex || result.matchIndex !== matchIndex,
    );
    if (winnerId !== null) {
      updatedResults.push({
        roundIndex,
        matchIndex,
        winnerId,
        score,
        ...(tieBreakReason ? { tieBreakReason } : {}),
      });
    }
    const draw = { ...saved.draw, results: updatedResults };
    await saved.update({ draw }, { transaction });
    return {
      outcome: "updated",
      data: { ...draw, createdAt: saved.createdAt },
    };
  });
}
