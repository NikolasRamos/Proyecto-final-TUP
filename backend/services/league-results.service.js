import { leagueScoresMatch } from "../../shared/league-results.js";
import TournamentInitialDraw from "../models/TournamentInitialDraw.js";
import { withLeagueFixture } from "../strategies/tournament-formats/league-fixture.js";
import { withLockedTournament } from "./tournament-transaction.js";

function withLockedLeagueDraw(id, operation) {
  return withLockedTournament(id, async (tournament, transaction) => {
    if (
      tournament.modality !== "league" ||
      tournament.status !== "in_progress"
    ) {
      return {
        outcome: "conflict",
        message: "Solo se pueden modificar partidas de una liga en curso",
      };
    }

    const saved = await TournamentInitialDraw.findByPk(id, { transaction });
    if (saved?.draw.format !== "league") {
      return {
        outcome: "conflict",
        message: "La liga todavía no tiene un fixture guardado",
      };
    }

    return operation(withLeagueFixture(saved.draw), saved, transaction);
  });
}

export function setLeagueResult(id, decision) {
  return withLockedLeagueDraw(id, async (draw, saved, transaction) => {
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

    if (leagueScoresMatch(currentScore, score)) {
      return {
        outcome: "updated",
        data: { ...draw, createdAt: saved.createdAt },
      };
    }
    if (!leagueScoresMatch(currentScore, expectedScore)) {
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

export function rescheduleLeagueMatch(id, decision, userId) {
  return withLockedLeagueDraw(id, async (draw, saved, transaction) => {
    const { roundIndex, matchIndex, dateIndex, expectedRevision, reason } =
      decision;
    const slot = draw.sections[roundIndex]?.slots[matchIndex];
    if (slot?.kind !== "match") return { outcome: "match_not_found" };
    if (dateIndex > draw.sections.length) {
      return {
        outcome: "invalid_date",
        message: "Elegí una fecha de la liga o la fecha de recuperación",
      };
    }

    const sameMatch = (entry) =>
      entry.roundIndex === roundIndex && entry.matchIndex === matchIndex;
    if (draw.leagueResults?.some(sameMatch)) {
      return {
        outcome: "conflict",
        message: "La partida ya tiene un marcador guardado",
      };
    }

    const schedule = draw.leagueSchedule ?? [];
    const current = schedule.find(sameMatch);
    const revision = current?.revision ?? 0;
    if (revision !== expectedRevision) {
      return {
        outcome: "conflict",
        message: "La fecha de la partida cambió. Recargá el tablero",
      };
    }
    if (dateIndex === (current?.dateIndex ?? roundIndex)) {
      return {
        outcome: "invalid_date",
        message: "Elegí una fecha distinta de la actual",
      };
    }

    const leagueSchedule = schedule.filter((entry) => !sameMatch(entry));
    leagueSchedule.push({
      roundIndex,
      matchIndex,
      dateIndex,
      revision: revision + 1,
      reason,
      updatedBy: userId,
      updatedAt: new Date().toISOString(),
    });
    const updatedDraw = { ...draw, leagueSchedule };
    await saved.update({ draw: updatedDraw }, { transaction });
    return {
      outcome: "updated",
      data: { ...updatedDraw, createdAt: saved.createdAt },
    };
  });
}
