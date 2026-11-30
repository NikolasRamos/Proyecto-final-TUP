import type { Request, Response } from "express";
import jwt from "jsonwebtoken";
import { UniqueConstraintError } from "sequelize";

import Role from "../models/role.js";
import User from "../models/user.js";
import { loginSchema, registerSchema } from "../schemas/auth.schema.js";
import {
  emailMatches,
  getAccountEmailConfig,
  sendAccountEmail,
} from "../services/account-email.service.js";
import { sendWelcomeEmail } from "../services/resend-email.service.js";

function duplicateEmail(response: Response): Response {
  return response.status(409).json({
    success: false,
    message: "El correo electrónico ya se encuentra registrado",
  });
}

export async function register(
  request: Request,
  response: Response,
): Promise<Response> {
  const validation = registerSchema.safeParse(request.body);

  if (!validation.success) {
    return response.status(400).json({
      success: false,
      message: validation.error.issues[0].message,
    });
  }

  const { nombre, email, password } = validation.data;
  const emailConfig = getAccountEmailConfig();

  try {
    const existingUser = await User.findOne({
      attributes: ["idUsuario"],
      where: emailMatches(email),
      paranoid: false,
    });

    if (existingUser) return duplicateEmail(response);

    const role = await Role.findOne({ where: { nombre: "participante" } });

    if (!role) {
      return response.status(500).json({
        success: false,
        message: "El registro de usuarios no está disponible",
      });
    }

    const user = await User.create({
      nombre,
      email,
      password,
      idRol: role.idRol,
      emailVerificationPending: Boolean(emailConfig),
    });
    const { idUsuario, idRol, createdAt, updatedAt } = user;
    if (emailConfig) {
      try {
        await sendAccountEmail(idUsuario, "verify", emailConfig);
      } catch {
        console.warn("No se pudo preparar el correo de verificación");
      }
    } else {
      await sendWelcomeEmail({ nombre, email });
    }

    return response.status(201).json({
      success: true,
      message: "Usuario registrado con éxito",
      data: {
        idUsuario,
        nombre,
        email,
        idRol,
        createdAt,
        updatedAt,
        requiresEmailVerification: Boolean(emailConfig),
      },
    });
  } catch (error) {
    if (error instanceof UniqueConstraintError) return duplicateEmail(response);

    return response.status(500).json({
      success: false,
      message: "Error al registrar el usuario",
    });
  }
}

export async function login(
  request: Request,
  response: Response,
): Promise<Response> {
  const validation = loginSchema.safeParse(request.body);

  if (!validation.success) {
    return response.status(400).json({
      success: false,
      message: validation.error.issues[0].message,
    });
  }

  const { email, password } = validation.data;
  const secret = process.env.JWT_SECRET?.trim();

  if (!secret) {
    return response.status(500).json({
      success: false,
      message: "El inicio de sesión no está disponible",
    });
  }

  try {
    const users = await User.findAll({ where: emailMatches(email), limit: 2 });
    const [user] = users;

    if (users.length !== 1 || !(await user.validPassword(password))) {
      return response.status(401).json({
        success: false,
        message: "Correo o contraseña incorrectos",
      });
    }

    if (user.emailVerificationPending) {
      return response.status(403).json({
        success: false,
        message: "Confirmá tu correo electrónico antes de iniciar sesión.",
      });
    }

    const { idUsuario, idRol, nombre, email: userEmail, sessionVersion } = user;
    const token = jwt.sign({ idUsuario, idRol, sessionVersion }, secret, {
      expiresIn: "8h",
    });

    return response.status(200).json({
      success: true,
      message: "Inicio de sesión exitoso",
      token,
      data: { idUsuario, nombre, email: userEmail, idRol },
    });
  } catch {
    return response.status(500).json({
      success: false,
      message: "Error en el inicio de sesión",
    });
  }
}

export async function getCurrentSession(
  _request: Request,
  response: Response,
): Promise<Response> {
  const user: User = response.locals.authUser;
  const { idUsuario, nombre, email, idRol } = user;

  response.set("Cache-Control", "private, no-store");

  try {
    const role = await Role.findByPk(idRol);
    if (!role) {
      return response.status(403).json({
        success: false,
        message: "La cuenta no tiene un rol disponible",
      });
    }

    return response.status(200).json({
      success: true,
      data: { idUsuario, nombre, email, idRol, role: role.nombre },
    });
  } catch {
    return response.status(500).json({
      success: false,
      message: "No se pudo consultar la sesión",
    });
  }
}
