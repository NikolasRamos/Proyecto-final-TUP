import { Router } from "express";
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
router.get("/me", requireSession, getCurrentSession);

export default router;
