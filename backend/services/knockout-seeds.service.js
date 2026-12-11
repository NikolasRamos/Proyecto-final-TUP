import TournamentInitialDraw from "../models/TournamentInitialDraw.js";
import { withLockedTournament } from "./tournament-transaction.js";

export function swapKnockoutSeeds(
  id,
  { entrantIds, expectedRevision },
  userId,
) {
  return swapOpeningPositions(
    id,
    { entrantIds, expectedRevision },
    userId,
    "single_elimination",
  );
}

export function swapSwissOpening(id, decision, userId) {
  return swapOpeningPositions(id, decision, userId, "swiss");
}

function swapOpeningPositions(
  id,
  { entrantIds, expectedRevision },
  userId,
  format,
) {
  const swiss = format === "swiss";
  const adjustmentKey = swiss ? "swissAdjustment" : "knockoutAdjustment";
  const opening = swiss ? "la primera ronda del Suizo" : "la llave";
  return withLockedTournament(id, async (tournament, transaction) => {
    if (tournament.modality !== format || tournament.status !== "preparing") {
      return {
        outcome: "conflict",
        message: `Solo podés ajustar ${opening} mientras el torneo está en preparación`,
      };
    }
    const saved = await TournamentInitialDraw.findByPk(id, { transaction });
    const draw = saved?.draw;
    if (draw?.format !== format || !draw.sections[0]) {
      return {
        outcome: "conflict",
        message: "El torneo todavía no tiene un sorteo guardado",
      };
    }
    const revision = draw[adjustmentKey]?.revision ?? 0;
    if (revision !== expectedRevision) {
      return {
        outcome: "conflict",
        message: "El sorteo cambió. Recargá el tablero antes de guardar",
      };
    }

    const idsKey = "teams" in draw ? "teamIds" : "participantIds";
    const [firstRound, ...remaining] = draw.sections;
    const placedIds = new Set(firstRound.slots.flatMap((slot) => slot[idsKey]));
    if (!entrantIds.every((entrantId) => placedIds.has(entrantId))) {
      return {
        outcome: "invalid_entrants",
        message: `Elegí dos participantes de ${opening}`,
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
      [adjustmentKey]: {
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
