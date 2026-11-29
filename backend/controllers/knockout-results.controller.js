import { z } from "zod";

import { tournamentIdSchema } from "../schemas/tournament.schema.js";
import { setKnockoutResult } from "../services/knockout-results.service.js";

const entrantId = z.number().int().positive();
const decisionSchema = z.strictObject({
  roundIndex: z.number().int().nonnegative(),
  matchIndex: z.number().int().nonnegative(),
  winnerId: entrantId.nullable(),
  expectedWinnerId: entrantId.nullable(),
  entrantIds: z.tuple([entrantId, entrantId]),
});

export async function setKnockoutResultHandler(request, response) {
  const id = tournamentIdSchema.safeParse(request.params.id);
  const decision = decisionSchema.safeParse(request.body);
  if (!id.success || !decision.success)
    return response
      .status(400)
      .json({ message: "La selección del resultado no es válida" });

  try {
    const result = await setKnockoutResult(id.data, decision.data);
    if (result.outcome === "not_found")
      return response.status(404).json({ message: "Torneo no encontrado" });
    if (result.outcome === "match_not_found")
      return response.status(404).json({ message: "Cruce no encontrado" });
    if (result.outcome === "conflict")
      return response.status(409).json({ message: result.message });
    return response.status(200).json({ data: result.data });
  } catch {
    return response
      .status(500)
      .json({ message: "No se pudo actualizar el resultado del cruce" });
  }
}
