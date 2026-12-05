import { swissSlotIds } from "../../shared/swiss-results.js";
import TournamentInitialDraw from "../models/TournamentInitialDraw.js";
import { withLockedTournament } from "./tournament-transaction.js";

function conflict(message) {
  return { outcome: "conflict", message };
}

export function scheduleSwissMatch(id, decision, userId) {
  return withLockedTournament(id, async (tournament, transaction) => {
    if (
      tournament.modality !== "swiss" ||
      tournament.status !== "in_progress"
    ) {
      return conflict("Solo se pueden programar partidas de un Suizo en curso");
    }
    const saved = await TournamentInitialDraw.findByPk(id, { transaction });
    const draw = saved?.draw;
    if (draw?.format !== "swiss") {
      return conflict("El Suizo todavía no tiene cruces guardados");
    }

    const { roundIndex, matchIndex, entrantIds, expectedRevision, reason } =
      decision;
    const slot = draw.sections[roundIndex]?.slots[matchIndex];
    if (slot?.kind !== "match") return { outcome: "match_not_found" };
    const [left, right] = swissSlotIds(slot);
    if (left !== entrantIds[0] || right !== entrantIds[1]) {
      return conflict(
        "Los participantes del cruce cambiaron. Recargá el tablero",
      );
    }

    const sameMatch = (entry) =>
      entry.roundIndex === roundIndex && entry.matchIndex === matchIndex;
    if (draw.results?.some(sameMatch)) {
      return conflict("La partida ya tiene un resultado guardado");
    }
    const schedule = draw.swissSchedule ?? [];
    const revision = schedule.find(sameMatch)?.revision ?? 0;
    if (revision !== expectedRevision) {
      return conflict("La fecha de la partida cambió. Recargá el tablero");
    }

    const swissSchedule = schedule.filter((entry) => !sameMatch(entry));
    swissSchedule.push({
      roundIndex,
      matchIndex,
      scheduledAt: new Date(decision.scheduledAt).toISOString(),
      revision: revision + 1,
      reason,
      updatedBy: userId,
      updatedAt: new Date().toISOString(),
    });
    const updatedDraw = { ...draw, swissSchedule };
    await saved.update({ draw: updatedDraw }, { transaction });
    return {
      outcome: "updated",
      data: { ...updatedDraw, createdAt: saved.createdAt },
    };
  });
}
