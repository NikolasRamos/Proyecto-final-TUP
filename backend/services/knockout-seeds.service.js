import TournamentInitialDraw from "../models/TournamentInitialDraw.js";
import { withLockedTournament } from "./tournament-transaction.js";

export function swapKnockoutSeeds(
  id,
  { entrantIds, expectedRevision },
  userId,
) {
  return withLockedTournament(id, async (tournament, transaction) => {
    if (
      tournament.modality !== "single_elimination" ||
      tournament.status !== "preparing"
    ) {
      return {
        outcome: "conflict",
        message:
          "Solo podés ajustar la llave de Eliminación simple mientras está en preparación",
      };
    }
    const saved = await TournamentInitialDraw.findByPk(id, { transaction });
    const draw = saved?.draw;
    if (draw?.format !== "single_elimination" || !draw.sections[0]) {
      return {
        outcome: "conflict",
        message: "El torneo todavía no tiene una llave guardada",
      };
    }
    const revision = draw.knockoutAdjustment?.revision ?? 0;
    if (revision !== expectedRevision) {
      return {
        outcome: "conflict",
        message: "La llave cambió. Recargala antes de guardar",
      };
    }

    const idsKey = "teams" in draw ? "teamIds" : "participantIds";
    const [firstRound, ...remaining] = draw.sections;
    const placedIds = new Set(firstRound.slots.flatMap((slot) => slot[idsKey]));
    if (!entrantIds.every((entrantId) => placedIds.has(entrantId))) {
      return {
        outcome: "invalid_entrants",
        message: "Elegí dos participantes de esta llave",
      };
    }
    const [firstId, secondId] = entrantIds;
    const replacements = new Map([
      [firstId, secondId],
      [secondId, firstId],
    ]);
    const slots = firstRound.slots.map((slot) => ({
      ...slot,
      [idsKey]: slot[idsKey].map(
        (entrantId) => replacements.get(entrantId) ?? entrantId,
      ),
    }));
    const updatedDraw = {
      ...draw,
      sections: [{ ...firstRound, slots }, ...remaining],
      knockoutAdjustment: {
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
