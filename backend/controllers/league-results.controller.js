import { z } from "zod";

import { MAX_LEAGUE_SCORE } from "../../shared/league-results.js";
import { tournamentIdSchema } from "../schemas/tournament.schema.js";
import { setLeagueResult } from "../services/league-results.service.js";

const points = z.number().int().min(0).max(MAX_LEAGUE_SCORE);
const score = z.tuple([points, points]).nullable();
const decisionSchema = z.strictObject({
  roundIndex: z.number().int().nonnegative(),
  matchIndex: z.number().int().nonnegative(),
  score,
  expectedScore: score,
});

export async function setLeagueResultHandler(request, response) {
  const id = tournamentIdSchema.safeParse(request.params.id);
  const decision = decisionSchema.safeParse(request.body);
  if (!id.success || !decision.success) {
    return response
      .status(400)
      .json({ message: "El marcador de la liga no es válido" });
  }

  try {
    const result = await setLeagueResult(id.data, decision.data);
    if (result.outcome === "not_found")
      return response.status(404).json({ message: "Torneo no encontrado" });
    if (result.outcome === "match_not_found")
      return response.status(404).json({ message: "Partida no encontrada" });
    if (result.outcome === "conflict")
      return response.status(409).json({ message: result.message });
    return response.status(200).json({ data: result.data });
  } catch {
    return response
      .status(500)
      .json({ message: "No se pudo actualizar el marcador" });
  }
}
