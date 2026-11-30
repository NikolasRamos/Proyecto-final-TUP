import type { Request, Response } from "express";

import type { AccountEmailPurpose } from "../models/account-email-token.js";
import User from "../models/user.js";
import {
  accountEmailLinkSchema,
  requestAccountEmailSchema,
} from "../schemas/auth.schema.js";
import {
  consumeAccountEmailToken,
  emailMatches,
  getAccountEmailConfig,
  sendAccountEmail,
} from "../services/account-email.service.js";

export function requestAccountEmail(purpose: AccountEmailPurpose) {
  return async (request: Request, response: Response) => {
    const validation = requestAccountEmailSchema.safeParse(request.body);
    if (!validation.success) {
      return response
        .status(400)
        .json({ success: false, message: validation.error.issues[0].message });
    }

    const config = getAccountEmailConfig();
    if (!config) {
      return response
        .status(503)
        .json({
          success: false,
          message: "El envío de correos no está disponible por el momento.",
        });
    }

    try {
      const users = await User.findAll({
        attributes: ["idUsuario"],
        where: emailMatches(validation.data.email),
        limit: 2,
      });
      if (users.length === 1)
        await sendAccountEmail(users[0].idUsuario, purpose, config);
    } catch {
      console.warn("No se pudo preparar un correo de acceso a la cuenta");
    }

    return response.status(202).json({
      success: true,
      message:
        "Si el correo corresponde a una cuenta que puede usar esta opción, recibirás un enlace.",
    });
  };
}

export function completeAccountEmail(purpose: AccountEmailPurpose) {
  return async (request: Request, response: Response) => {
    const validation = accountEmailLinkSchema.safeParse(request.body);
    if (!validation.success) {
      return response
        .status(400)
        .json({ success: false, message: validation.error.issues[0].message });
    }

    try {
      const { token, password } = validation.data;
      if (!(await consumeAccountEmailToken(purpose, token, password))) {
        return response.status(400).json({
          success: false,
          message:
            purpose === "verify"
              ? "El enlace ya no es válido o la contraseña es incorrecta."
              : "El enlace ya no es válido. Solicitá uno nuevo.",
        });
      }
      return response.status(200).json({
        success: true,
        message:
          purpose === "verify"
            ? "Tu correo quedó confirmado. Ya podés iniciar sesión."
            : "Tu contraseña se actualizó. Ya podés iniciar sesión.",
      });
    } catch {
      return response.status(500).json({
        success: false,
        message: "No se pudo completar la solicitud. Volvé a intentar.",
      });
    }
  };
}
