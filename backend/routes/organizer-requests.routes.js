import { Router } from "express";

import {
  createOrganizerRequestHandler,
  decideOrganizerRequestHandler,
  getMyOrganizerRequestHandler,
  listOrganizerRequestsHandler,
} from "../controllers/organizer-requests.controller.js";
import { requireAdministrator, requireSession } from "../middlewares/auth.middleware.js";

const organizerRequestsRouter = Router();

organizerRequestsRouter.use(requireSession);
organizerRequestsRouter.get("/mine", getMyOrganizerRequestHandler);
organizerRequestsRouter.post("/", createOrganizerRequestHandler);
organizerRequestsRouter.get("/", requireAdministrator, listOrganizerRequestsHandler);
organizerRequestsRouter.patch(
  "/:requestId",
  requireAdministrator,
  decideOrganizerRequestHandler,
);

export default organizerRequestsRouter;
