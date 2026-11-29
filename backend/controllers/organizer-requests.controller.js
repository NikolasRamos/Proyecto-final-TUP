import { z } from "zod";

import { entityIdSchema } from "../schemas/id.schema.js";
import { listTeamsQuerySchema } from "../schemas/team.schema.js";
import {
  createOrganizerRequest,
  decideOrganizerRequest,
  getMyOrganizerRequest,
  listOrganizerRequests,
} from "../services/organizer-requests.service.js";

const paginationSchema = listTeamsQuerySchema.pick({ page: true, limit: true });
const listQuerySchema = paginationSchema.extend({
  status: z.enum(["pending", "accepted", "rejected"]).optional(),
});
const createSchema = z.strictObject({
  message: z
    .string({ error: "El mensaje es obligatorio" })
    .trim()
    .min(10, "El mensaje debe tener al menos 10 caracteres")
    .max(1000, "El mensaje no puede superar los 1000 caracteres"),
});
const decisionSchema = z.strictObject({
  status: z.enum(["accepted", "rejected"]),
});
const paramsSchema = z.object({ requestId: entityIdSchema });

const errors = {
  account_not_found: [404, "No se encontró la cuenta del usuario"],
  role_not_found: [500, "Los roles de la cuenta no están disponibles"],
  already_pending: [409, "Ya tenés una solicitud pendiente"],
  already_organizer: [409, "Tu cuenta ya es organizador"],
  forbidden: [403, "Tu cuenta no tiene permiso para esta operación"],
  request_not_found: [404, "Solicitud no encontrada"],
  already_decided: [409, "La solicitud ya fue respondida"],
};

function respond(response, outcome) {
  if (outcome.outcome === "created" || outcome.outcome === "decided")
    return response.status(outcome.outcome === "created" ? 201 : 200).json({
      data: outcome.request,
    });
  const [status, message] = errors[outcome.outcome];
  return response.status(status).json({ message });
}

function handler(schema, read, action) {
  return async (request, response) => {
    const parsed = schema.safeParse(read(request));
    if (!parsed.success)
      return response.status(400).json({
        message: "Los datos de la solicitud no son válidos",
      });
    try {
      return await action(
        parsed.data,
        request,
        response,
        response.locals.authUser.idUsuario,
      );
    } catch {
      return response
        .status(500)
        .json({ message: "No se pudo completar la operación" });
    }
  };
}

export const getMyOrganizerRequestHandler = handler(
  z.object({}),
  () => ({}),
  async (_query, _request, response, userId) =>
    response.json(await getMyOrganizerRequest(userId)),
);

export const createOrganizerRequestHandler = handler(
  createSchema,
  (request) => request.body,
  async ({ message }, _request, response, userId) =>
    respond(response, await createOrganizerRequest(userId, message)),
);

export const listOrganizerRequestsHandler = handler(
  listQuerySchema,
  (request) => request.query,
  async (query, _request, response) =>
    response.json(await listOrganizerRequests(query)),
);

export const decideOrganizerRequestHandler = handler(
  paramsSchema.extend({ body: decisionSchema }),
  (request) => ({ ...request.params, body: request.body }),
  async ({ requestId, body }, _request, response, actorId) =>
    respond(
      response,
      await decideOrganizerRequest(requestId, actorId, body.status),
    ),
);
