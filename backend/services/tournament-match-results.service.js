import { gauntletStepsFromDraw } from "../../shared/gauntlet-ladder.js";
import {
  canUndoKnockoutResult,
  knockoutRoundsFromDraw,
} from "../../shared/knockout-bracket.js";
import { scoreWinner } from "../../shared/scored-match.js";
import {
  isSwissRoundComplete,
  swissResultKey,
  swissResultsByKey,
  swissSlotIds,
} from "../../shared/swiss-results.js";
import TournamentInitialDraw from "../models/TournamentInitialDraw.js";
import { withGroupFixtures } from "../strategies/tournament-formats/groups-playoff-fixtures.js";
import { nextSwissSection } from "../strategies/tournament-formats/swiss-pairings.js";
import { withLockedTournament } from "./tournament-transaction.js";

function conflict(message) {
  return { outcome: "conflict", message };
}

export function setTournamentMatchResult(id, decision) {
  return withLockedTournament(id, async (tournament, transaction) => {
    const swiss = tournament.modality === "swiss";
    const gauntlet = tournament.modality === "gauntlet";
    const groupsPlayoff = tournament.modality === "groups_playoff";
    const knockout =
      tournament.modality === "single_elimination" || groupsPlayoff;
    if (
      tournament.status !== "in_progress" ||
      !(swiss || gauntlet || knockout)
    ) {
      return conflict(
        "Solo se registran ganadores de Eliminación simple, Suizo, Gauntlet o playoff mientras el torneo está en curso",
      );
    }

    const saved = await TournamentInitialDraw.findByPk(id, { transaction });
    if (!saved || saved.draw.format !== tournament.modality) {
      return conflict("El torneo todavía no tiene cruces guardados");
    }
    if (groupsPlayoff && !saved.draw.playoffSections) {
      return conflict(
        "Generá la llave de playoff antes de registrar resultados",
      );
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
    const rounds = knockout ? knockoutRoundsFromDraw(saved.draw) : null;
    const ladder = gauntlet ? gauntletStepsFromDraw(saved.draw) : null;
    const slot = swiss
      ? saved.draw.sections[roundIndex]?.slots[matchIndex]
      : null;
    const match = swiss
      ? slot && {
          entrants: swissSlotIds(slot),
          bye: slot.kind !== "match",
          result: swissResultsByKey(results).get(
            swissResultKey(roundIndex, matchIndex),
          ),
        }
      : ladder && matchIndex === 0
        ? ladder[roundIndex]
        : rounds?.[roundIndex]?.[matchIndex];
    if (!match) return { outcome: "match_not_found" };
    if (
      match.bye ||
      match.entrants.length !== 2 ||
      match.entrants.includes(null)
    )
      return conflict("El cruce todavía no admite un resultado");
    const currentWinner = match.result?.winnerId ?? null;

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
      const automaticWinner = scoreWinner(entrantIds, score);
      if (automaticWinner === null && !tieBreakReason) {
        return {
          outcome: "invalid_score",
          message: "Explicá cómo se resolvió el empate",
        };
      }
      if (
        automaticWinner !== null &&
        (automaticWinner !== winnerId || tieBreakReason)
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
      winnerId === currentWinner &&
      score?.[0] === previousScore?.[0] &&
      score?.[1] === previousScore?.[1] &&
      tieBreakReason === match.result?.tieBreakReason
    )
      return {
        outcome: "updated",
        data: { ...withGroupFixtures(saved.draw), createdAt: saved.createdAt },
      };
    if (expectedWinnerId !== currentWinner)
      return conflict("El resultado cambió. Volvé a revisar el tablero");

    if (winnerId === null) {
      if (swiss && results.some((result) => result.roundIndex > roundIndex)) {
        return conflict(
          "Deshacé primero los resultados de las rondas siguientes",
        );
      }
      if (rounds && !canUndoKnockoutResult(rounds, roundIndex, matchIndex)) {
        return conflict("Deshacé primero el resultado del cruce siguiente");
      }
      if (ladder?.[roundIndex + 1]?.result) {
        return conflict("Deshacé primero el resultado del desafío siguiente");
      }
    }
    if (winnerId !== null && currentWinner !== null)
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
    if (swiss && winnerId === null) {
      draw.sections = draw.sections.slice(0, roundIndex + 1);
      if (draw.swissSchedule) {
        draw.swissSchedule = draw.swissSchedule.filter(
          (entry) => entry.roundIndex <= roundIndex,
        );
      }
      delete draw.swissTieBreaks;
    }
    if (
      swiss &&
      winnerId !== null &&
      draw.sections.length === roundIndex + 1 &&
      draw.sections.length < tournament.swissRounds &&
      isSwissRoundComplete(draw, roundIndex)
    ) {
      draw.sections = [...draw.sections, nextSwissSection(draw)];
    }
    await saved.update({ draw }, { transaction });
    return {
      outcome: "updated",
      data: { ...withGroupFixtures(draw), createdAt: saved.createdAt },
    };
  });
}
