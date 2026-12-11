import { z } from "zod";

import { listTournamentOccupancy } from "../services/tournament-occupancy.service.js";

const occupancyPageSize = 6;
const occupancyQuery = z.object({
  page: z.coerce
    .number()
    .int()
    .min(1)
    .max(Math.floor(Number.MAX_SAFE_INTEGER / occupancyPageSize))
    .default(1),
});

export async function getTournamentOccupancyHandler(request, response) {
  const query = occupancyQuery.safeParse(request.query);
  if (!query.success)
    return response
      .status(400)
      .json({ message: "La página de ocupación no es válida" });

  try {
    const result = await listTournamentOccupancy(
      query.data.page,
      occupancyPageSize,
    );
    response.set("Cache-Control", "no-store");
    return response.json(result);
  } catch {
    return response
      .status(500)
      .json({ message: "No se pudo cargar la ocupación de inscripciones" });
  }
}
