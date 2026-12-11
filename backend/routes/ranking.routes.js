import { Router } from "express";
import { z } from "zod";

import { listRanking } from "../services/ranking.service.js";

const router = Router();

const querySchema = z.object({
  category: z.enum(["players", "teams", "team-players"]).default("players"),
  search: z.string().trim().max(120).default(""),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

router.get("/", async (request, response) => {
  const query = querySchema.safeParse(request.query);
  if (!query.success) {
    return response.status(400).json({
      message: "Los filtros del ranking no son válidos",
      errors: query.error.issues.map(({ path, message }) => ({
        field: path.join("."),
        message,
      })),
    });
  }

  try {
    const ranking = await listRanking(query.data);
    return response.json(ranking);
  } catch {
    return response
      .status(500)
      .json({ message: "No se pudo cargar el ranking" });
  }
});

export default router;
