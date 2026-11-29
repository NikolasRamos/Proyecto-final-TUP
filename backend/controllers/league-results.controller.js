import { z } from "zod";

import { MAX_LEAGUE_SCORE } from "../../shared/league-results.js";
import { MAX_TIE_BREAK_REASON_LENGTH } from "../../shared/scored-match.js";
import { tournamentIdSchema } from "../schemas/tournament.schema.js";
import {
  generateGroupPlayoff,
  setGroupResult,
} from "../services/groups-playoff.service.js";
import { setLeagueResult } from "../services/league-results.service.js";

const points = z.number().int().min(0).max(MAX_LEAGUE_SCORE);
const score = z.tuple([points, points]).nullable();
const decisionSchema = z.strictObject({
  roundIndex: z.number().int().nonnegative(),
  matchIndex: z.number().int().nonnegative(),
  score,
  expectedScore: score,
});

const groupDecisionSchema = decisionSchema.extend({
  groupIndex: z.number().int().nonnegative(),
});
const playoffDecisionSchema = z.strictObject({
  tieBreaks: z.array(
    z.strictObject({
      groupIndex: z.number().int().nonnegative(),
      entrantIds: z.array(z.number().int().positive()).min(1),
      reason: z.string().trim().min(1).max(MAX_TIE_BREAK_REASON_LENGTH),
    }),
  ),
});

function drawChangeHandler(schema, operation, invalidMessage, errorMessage) {
  return async (request, response) => {
    const id = tournamentIdSchema.safeParse(request.params.id);
    const decision = schema.safeParse(request.body);
    if (!id.success || !decision.success) {
      return response.status(400).json({ message: invalidMessage });
    }
    try {
      const result = await operation(id.data, decision.data);
      if (result.outcome === "not_found")
        return response.status(404).json({ message: "Torneo no encontrado" });
      if (result.outcome === "match_not_found")
        return response.status(404).json({ message: "Partida no encontrada" });
      if (result.outcome === "conflict")
        return response.status(409).json({ message: result.message });
      return response.status(200).json({ data: result.data });
    } catch {
      return response.status(500).json({ message: errorMessage });
    }
  };
}

export const setLeagueResultHandler = drawChangeHandler(
  decisionSchema,
  setLeagueResult,
  "El marcador de la liga no es válido",
  "No se pudo actualizar el marcador",
);
export const setGroupResultHandler = drawChangeHandler(
  groupDecisionSchema,
  setGroupResult,
  "El marcador del grupo no es válido",
  "No se pudo actualizar el marcador",
);
export const generateGroupPlayoffHandler = drawChangeHandler(
  playoffDecisionSchema,
  generateGroupPlayoff,
  "Los datos del playoff no son válidos",
  "No se pudo generar el playoff",
);
