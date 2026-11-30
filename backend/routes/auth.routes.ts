import { Router } from "express";
import {
  completeAccountEmail,
  requestAccountEmail,
} from "../controllers/account-email.controller.js";
import {
  getCurrentSession,
  login,
  register,
} from "../controllers/auth.controller.js";
import { requireSession } from "../middlewares/auth.middleware.js";
import { requireRecaptcha } from "../middlewares/recaptcha.middleware.js";

const router = Router();

router.post("/register", requireRecaptcha, register);
router.post("/login", requireRecaptcha, login);
router.post(
  "/resend-verification",
  requireRecaptcha,
  requestAccountEmail("verify"),
);
router.post("/forgot-password", requireRecaptcha, requestAccountEmail("reset"));
router.post("/verify-email", completeAccountEmail("verify"));
router.post("/reset-password", completeAccountEmail("reset"));
router.get("/me", requireSession, getCurrentSession);

export default router;
