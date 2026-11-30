import { isSwissComplete } from "../../shared/swiss-results.js";
import {
  findSwissTieBreak,
  sameSwissEntrants,
  swissStandingGroups,
} from "../../shared/swiss-standings.js";
import TournamentInitialDraw from "../models/TournamentInitialDraw.js";
import { withLockedTournament } from "./tournament-transaction.js";

function sameDecision(a, b) {
  if (!a || !b) return a === b;
  return (
    a.reason === b.reason &&
    a.order.length === b.order.length &&
    a.order.every((id, index) => id === b.order[index])
  );
}

export function setSwissTieBreak(
  id,
  { entrantIds, points, scoredPoints, expected, tieBreak },
) {
  return withLockedTournament(id, async (tournament, transaction) => {
    if (
      tournament.modality !== "swiss" ||
      tournament.status !== "in_progress"
    ) {
      return {
        outcome: "conflict",
        message: "Solo se pueden cambiar los desempates de un Suizo en curso",
      };
    }
    const saved = await TournamentInitialDraw.findByPk(id, { transaction });
    if (
      saved?.draw.format !== "swiss" ||
      !isSwissComplete(saved.draw, tournament.swissRounds)
    ) {
      return {
        outcome: "conflict",
        message: "Completá todas las rondas antes de ordenar un empate",
      };
    }

    const groups = swissStandingGroups(saved.draw, true);
    const group = groups.find(
      (group) =>
        group.entrants.length > 1 &&
        group.points === points &&
        group.scoredPoints === scoredPoints &&
        sameSwissEntrants(
          group.entrants.map(({ id }) => id),
          entrantIds,
        ),
    );
    if (!group) {
      return {
        outcome: "conflict",
        message: "El empate cambió. Recargá la clasificación",
      };
    }
    if (tieBreak && !sameSwissEntrants(tieBreak.order, entrantIds)) {
      return {
        outcome: "invalid",
        message:
          "El orden debe incluir a todos los inscritos del empate una sola vez",
      };
    }

    const decisions = saved.draw.swissTieBreaks ?? [];
    const current = findSwissTieBreak(group, decisions);
    if (sameDecision(current, tieBreak)) {
      return {
        outcome: "updated",
        data: { ...saved.draw, createdAt: saved.createdAt },
      };
    }
    if (!sameDecision(current, expected)) {
      return {
        outcome: "conflict",
        message: "El desempate cambió. Recargá la clasificación",
      };
    }
    const swissTieBreaks = decisions.filter(
      ({ order }) => !sameSwissEntrants(order, entrantIds),
    );
    if (tieBreak) swissTieBreaks.push(tieBreak);

    const draw = { ...saved.draw, swissTieBreaks };
    await saved.update({ draw }, { transaction });
    return {
      outcome: "updated",
      data: { ...draw, createdAt: saved.createdAt },
    };
  });
}
