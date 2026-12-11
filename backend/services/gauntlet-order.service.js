import {
  gauntletSeedOrder,
  gauntletStepsFromDraw,
} from "../../shared/gauntlet-ladder.js";
import TournamentInitialDraw from "../models/TournamentInitialDraw.js";
import { withLockedTournament } from "./tournament-transaction.js";

function conflict(message) {
  return { outcome: "conflict", message };
}

export function changeGauntletOrder(id, decision, userId) {
  return withLockedTournament(id, async (tournament, transaction) => {
    const opening = decision.kind === "opening";
    if (
      tournament.modality !== "gauntlet" ||
      tournament.status !== (opening ? "preparing" : "in_progress")
    ) {
      return conflict(
        opening
          ? "El duelo inicial se puede ajustar mientras Gauntlet está en preparación"
          : "El próximo desafiante se puede ajustar mientras Gauntlet está en curso",
      );
    }

    const saved = await TournamentInitialDraw.findByPk(id, { transaction });
    const draw = saved?.draw;
    const currentOrder =
      draw?.format === "gauntlet" ? gauntletSeedOrder(draw) : [];
    if (currentOrder.length < 2)
      return conflict("Gauntlet todavía no tiene un sorteo guardado");
    const revision = draw.gauntletAdjustment?.revision ?? 0;
    if (revision !== decision.expectedRevision) {
      return conflict(
        "El orden de Gauntlet cambió. Recargá el tablero antes de guardar",
      );
    }

    let newOrder;
    if (opening) {
      const selected = decision.entrantIds;
      if (!selected.every((id) => currentOrder.includes(id))) {
        return conflict("Elegí dos equipos o jugadores del sorteo");
      }
      newOrder = [
        ...selected,
        ...currentOrder.filter((id) => !selected.includes(id)),
      ];
    } else {
      const steps = gauntletStepsFromDraw(draw);
      const nextIndex = steps.findIndex(({ result }) => !result);
      if (
        nextIndex < 1 ||
        nextIndex !== decision.roundIndex ||
        steps[nextIndex].entrants[0] !== decision.expectedIncumbentId
      ) {
        return conflict(
          "Revisá quién ganó el último duelo antes de elegir al próximo desafiante",
        );
      }

      const remaining = currentOrder.slice(nextIndex + 1);
      if (!remaining.includes(decision.entrantId)) {
        return conflict("Elegí un desafiante que todavía no haya jugado");
      }
      newOrder = [
        ...currentOrder.slice(0, nextIndex + 1),
        decision.entrantId,
        ...remaining.filter((id) => id !== decision.entrantId),
      ];
    }

    if (newOrder.every((id, index) => id === currentOrder[index])) {
      return {
        outcome: "updated",
        data: { ...draw, createdAt: saved.createdAt },
      };
    }
    const idsKey = "teams" in draw ? "teamIds" : "participantIds";
    const slots = [{ kind: "match", [idsKey]: newOrder.slice(0, 2) }];
    if (newOrder.length > 2)
      slots.push({ kind: "queue", [idsKey]: newOrder.slice(2) });
    const updatedDraw = {
      ...draw,
      sections: [{ ...draw.sections[0], slots }, ...draw.sections.slice(1)],
      gauntletAdjustment: {
        revision: revision + 1,
        updatedBy: userId,
        updatedAt: new Date().toISOString(),
      },
    };
    await saved.update({ draw: updatedDraw }, { transaction });
    return {
      outcome: "updated",
      data: { ...updatedDraw, createdAt: saved.createdAt },
    };
  });
}
