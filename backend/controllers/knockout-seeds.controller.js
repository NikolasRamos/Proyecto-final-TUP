import { z } from "zod";

import { tournamentIdSchema } from "../schemas/tournament.schema.js";
import { swapKnockoutSeeds } from "../services/knockout-seeds.service.js";

const entrantId = z.number().int().positive();
const decisionSchema = z.strictObject({
  entrantIds: z
    .tuple([entrantId, entrantId])
    .refine(([first, second]) => first !== second),
  expectedRevision: z.number().int().nonnegative(),
});

export async function swapKnockoutSeedsHandler(request, response) {
  const id = tournamentIdSchema.safeParse(request.params.id);
  const decision = decisionSchema.safeParse(request.body);
  if (!id.success || !decision.success) {
    return response
      .status(400)
      .json({ message: "Elegí dos participantes distintos de la llave" });
  }

  try {
    const result = await swapKnockoutSeeds(
      id.data,
      decision.data,
      response.locals.authUser.idUsuario,
    );
    if (result.outcome === "not_found")
      return response.status(404).json({ message: "Torneo no encontrado" });
    if (result.outcome === "invalid_entrants")
      return response.status(400).json({ message: result.message });
    if (result.outcome === "conflict")
      return response.status(409).json({ message: result.message });
    return response.json({ data: result.data });
  } catch {
    return response
      .status(500)
      .json({ message: "No se pudo guardar el ajuste de la llave" });
  }
}
