import {
  DEFAULT_FREE_FOR_ALL_WIN_METHOD,
  freeForAllEntrantIds,
  freeForAllLeaders,
} from "../../shared/free-for-all.js";
import TournamentInitialDraw from "../models/TournamentInitialDraw.js";
import { withLockedTournament } from "./tournament-transaction.js";

function conflict(message) {
  return { outcome: "conflict", message };
}

function scoreResult(entrants, { scores, tieBreak }) {
  const pointsByEntrant = new Map(
    scores.map(({ entrantId, points }) => [entrantId, points]),
  );
  if (
    scores.length !== entrants.length ||
    pointsByEntrant.size !== entrants.length ||
    entrants.some((id) => !pointsByEntrant.has(id))
  ) {
    return conflict("Cargá exactamente un puntaje para cada inscripción");
  }

  const leaders = freeForAllLeaders(scores);
  if (leaders.length === 1 && tieBreak) {
    return conflict("Con un solo líder, gana quien obtuvo más puntos");
  }
  if (
    leaders.length > 1 &&
    !leaders.some(({ entrantId }) => entrantId === tieBreak?.winnerId)
  ) {
    return conflict(
      "Elegí un ganador entre quienes empataron en el primer puesto",
    );
  }
  return {
    method: "points",
    scores,
    winnerId: tieBreak?.winnerId ?? leaders[0].entrantId,
    ...(tieBreak ? { tieBreakReason: tieBreak.reason } : {}),
  };
}

function eliminationResult(entrants, current, decision) {
  const eliminatedIds = current?.eliminatedIds ?? [];
  if (decision.kind === "undo_elimination") {
    if (!eliminatedIds.length)
      return conflict("Todavía no hay eliminaciones para deshacer");
    return { method: "elimination", eliminatedIds: eliminatedIds.slice(0, -1) };
  }
  if (entrants.length - eliminatedIds.length <= 1) {
    return conflict(
      "La partida ya tiene un ganador. Deshacé la última eliminación para corregirlo",
    );
  }
  const { entrantId } = decision;
  if (!entrants.includes(entrantId) || eliminatedIds.includes(entrantId)) {
    return conflict("Solo podés eliminar una inscripción que siga en juego");
  }
  return {
    method: "elimination",
    eliminatedIds: [...eliminatedIds, entrantId],
  };
}

export function updateFreeForAllResult(id, decision) {
  return withLockedTournament(id, async (tournament, transaction) => {
    if (
      tournament.modality !== "free_for_all" ||
      tournament.status !== "in_progress"
    ) {
      return conflict(
        "Solo se puede modificar una partida de Free-for-All en curso",
      );
    }
    const saved = await TournamentInitialDraw.findByPk(id, { transaction });
    if (saved?.draw.format !== "free_for_all") {
      return conflict("El torneo todavía no tiene una partida sorteada");
    }

    const method =
      tournament.freeForAllWinMethod ?? DEFAULT_FREE_FOR_ALL_WIN_METHOD;
    if ((method === "points") !== (decision.kind === "scores")) {
      return conflict(
        "La acción no corresponde al método de victoria del torneo",
      );
    }
    const current = saved.draw.freeForAllResult;
    const revision = current?.revision ?? 0;
    if (decision.expectedRevision !== revision) {
      return conflict(
        "El resultado cambió. Recargá el tablero antes de modificarlo",
      );
    }

    const entrants = freeForAllEntrantIds(saved.draw.sections);
    if (entrants.length < 2)
      return conflict("La partida no tiene suficientes inscripciones");
    const result =
      method === "points"
        ? scoreResult(entrants, decision)
        : eliminationResult(entrants, current, decision);
    if (result.outcome) return result;

    const draw = {
      ...saved.draw,
      freeForAllResult: { ...result, revision: revision + 1 },
    };
    await saved.update({ draw }, { transaction });
    return {
      outcome: "updated",
      data: { ...draw, createdAt: saved.createdAt },
    };
  });
}
