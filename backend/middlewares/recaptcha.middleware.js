import { verifyRecaptcha } from "../services/recaptcha.service.js";

const invalidMessage = "No pudimos verificar el CAPTCHA. Intentá de nuevo.";

export async function requireRecaptcha(request, response, next) {
  if (!process.env.RECAPTCHA_SECRET_KEY?.trim()) return next();

  const token = request.body?.recaptchaToken;
  if (typeof token !== "string" || !token.trim()) {
    return response.status(400).json({
      success: false,
      message: "Completá la verificación de que no sos un robot.",
    });
  }

  if (!(await verifyRecaptcha(token))) {
    return response.status(400).json({ success: false, message: invalidMessage });
  }

  next();
}
