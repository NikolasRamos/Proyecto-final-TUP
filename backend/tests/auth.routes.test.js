import jwt from "jsonwebtoken";
import { col, fn, UniqueConstraintError, where } from "sequelize";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import app from "../app.js";
import Role from "../models/role.js";
import User from "../models/user.js";

const secret = "clave-local-de-prueba-para-firmar-tokens";
const credentials = {
  nombre: "Participante de prueba",
  email: "participante@example.test",
  password: "UnaClaveDeEjemplo42",
};

function mockResend() {
  vi.stubEnv("RESEND_API_KEY", "re_clave_ficticia");
  vi.stubEnv("RESEND_FROM_EMAIL", "TorneX <bienvenida@example.test>");
  return vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () => Response.json({ id: "correo-de-prueba" }));
}

describe("Registro e inicio de sesión", () => {
  let insert;

  beforeEach(() => {
    vi.stubEnv("JWT_SECRET", secret);
    vi.stubEnv("RECAPTCHA_SECRET_KEY", "");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.spyOn(User, "findOne").mockResolvedValue(null);
    vi.spyOn(User, "findAll").mockResolvedValue([]);
    vi.spyOn(Role, "findOne").mockResolvedValue(
      Role.build({ idRol: 12, nombre: "participante" }),
    );
    insert = vi.spyOn(User.queryInterface, "insert");
    insert.mockImplementation(async (user) => {
      user.setDataValue("idUsuario", 42);
      return [user, 1];
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("registra y permite iniciar sesión con la misma contraseña", async () => {
    const registration = await request(app)
      .post("/api/auth/register")
      .send({
        ...credentials,
        nombre: ` ${credentials.nombre} `,
        email: ` ${credentials.email.toUpperCase()} `,
      });

    expect(registration.status).toBe(201);
    expect(registration.body.data).toMatchObject({
      idUsuario: 42,
      nombre: credentials.nombre,
      email: credentials.email,
      idRol: 12,
    });
    expect(registration.body.data).not.toHaveProperty("password");
    expect(Role.findOne).toHaveBeenCalledWith({
      where: { nombre: "participante" },
    });
    expect(insert).toHaveBeenCalledOnce();

    // Sequelize ejecutó los hooks del modelo antes de intentar persistirlo.
    const [savedUser] = insert.mock.calls[0];
    expect(savedUser.password).not.toBe(credentials.password);
    User.findAll.mockResolvedValue([savedUser]);

    const login = await request(app).post("/api/auth/login").send({
      email: credentials.email.toUpperCase(),
      password: credentials.password,
    });

    expect(User.findAll).toHaveBeenCalledWith({
      where: where(fn("lower", col("email")), credentials.email),
      limit: 2,
    });
    expect(login.status).toBe(200);
    expect(jwt.verify(login.body.token, secret)).toMatchObject({
      idUsuario: 42,
      idRol: 12,
    });
    expect(login.body.data).not.toHaveProperty("password");

    const denied = await request(app).post("/api/auth/login").send({
      email: credentials.email,
      password: "OtraClaveDistinta42",
    });
    expect(denied.status).toBe(401);
    expect(denied.body).not.toHaveProperty("token");
  });

  it.each([
    ["correo inválido", { email: "sin-arroba" }],
    ["contraseña corta", { password: "corta" }],
    ["contraseña de más de 72 bytes", { password: "ñ".repeat(37) }],
    ["rol enviado desde el cliente", { idRol: 1 }],
  ])("rechaza un registro con %s", async (_label, changes) => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({ ...credentials, ...changes });

    expect(response.status).toBe(400);
    expect(insert).not.toHaveBeenCalled();
  });

  it("responde 409 cuando el correo ya existe", async () => {
    const sendEmail = mockResend();
    User.findOne.mockResolvedValue(User.build({ idUsuario: 21 }));

    const response = await request(app)
      .post("/api/auth/register")
      .send(credentials);

    expect(response.status).toBe(409);
    expect(User.findOne).toHaveBeenCalledWith({
      attributes: ["idUsuario"],
      where: where(fn("lower", col("email")), credentials.email),
      paranoid: false,
    });
    expect(insert).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("responde 409 si el correo se registra durante otra solicitud", async () => {
    insert.mockRejectedValue(new UniqueConstraintError({ errors: [] }));

    const response = await request(app)
      .post("/api/auth/register")
      .send(credentials);

    expect(response.status).toBe(409);
  });

  it("envía la bienvenida al correo normalizado después de crear la cuenta", async () => {
    const sendEmail = mockResend().mockImplementation(async () => {
      expect(insert).toHaveBeenCalledOnce();
      return Response.json({ id: "correo-de-prueba" });
    });
    const registration = await request(app)
      .post("/api/auth/register")
      .send({ ...credentials, email: credentials.email.toUpperCase() });

    expect(registration.status).toBe(201);
    expect(sendEmail).toHaveBeenCalledExactlyOnceWith(
      "https://api.resend.com/emails",
      expect.objectContaining({
        method: "POST",
        headers: {
          Authorization: "Bearer re_clave_ficticia",
          "Content-Type": "application/json",
        },
        signal: expect.any(AbortSignal),
      }),
    );
    const message = JSON.parse(sendEmail.mock.calls[0][1].body);
    expect(message).toEqual({
      from: "TorneX <bienvenida@example.test>",
      to: [credentials.email],
      subject: "Te damos la bienvenida a TorneX",
      text: expect.stringContaining(credentials.nombre),
    });
  });

  it("omite el envío si falta el remitente", async () => {
    const sendEmail = mockResend();
    vi.stubEnv("RESEND_FROM_EMAIL", " ");
    const registration = await request(app)
      .post("/api/auth/register")
      .send(credentials);

    expect(registration.status).toBe(201);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it.each(["rechazo de Resend", "error de red"])(
    "conserva el registro exitoso ante %s",
    async (failure) => {
      const sendEmail = mockResend();
      if (failure === "error de red") {
        sendEmail.mockRejectedValueOnce(new TypeError("falló la red"));
      } else {
        sendEmail.mockResolvedValueOnce(new Response(null, { status: 503 }));
      }
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

      const registration = await request(app)
        .post("/api/auth/register")
        .send(credentials);

      expect(registration.status).toBe(201);
      expect(registration.body.data.idUsuario).toBe(42);
      expect(sendEmail).toHaveBeenCalledOnce();
      expect(warn).toHaveBeenCalledOnce();
    },
  );

  it("rechaza un inicio de sesión con el cuerpo incompleto", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: credentials.email });

    expect(response.status).toBe(400);
    expect(User.findAll).not.toHaveBeenCalled();
  });

  it("requiere un secreto configurado para emitir el token", async () => {
    vi.stubEnv("JWT_SECRET", "");

    const response = await request(app).post("/api/auth/login").send({
      email: credentials.email,
      password: credentials.password,
    });

    expect(response.status).toBe(500);
    expect(response.body).not.toHaveProperty("token");
  });
});

describe("GET /api/auth/me", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("rechaza un JWT previo a la recuperación de contraseña", async () => {
    vi.stubEnv("JWT_SECRET", secret);
    const user = User.build({
      ...credentials,
      idUsuario: 42,
      idRol: 12,
      sessionVersion: 1,
    });
    vi.spyOn(User, "findByPk").mockResolvedValue(user);
    const token = jwt.sign(
      { idUsuario: 42, idRol: 12, sessionVersion: 0 },
      secret,
      {
        expiresIn: "1h",
      },
    );

    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(401);
  });

  it("devuelve solo los datos de la sesión y el rol actual de la base", async () => {
    vi.stubEnv("JWT_SECRET", secret);
    const user = User.build({ ...credentials, idUsuario: 42, idRol: 12 });
    vi.spyOn(User, "findByPk").mockResolvedValue(user);
    vi.spyOn(Role, "findByPk").mockResolvedValue(
      Role.build({ idRol: 12, nombre: "organizador" }),
    );
    const token = jwt.sign({ idUsuario: 42, idRol: 30 }, secret, {
      expiresIn: "1h",
    });

    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toBe("private, no-store");
    expect(response.body).toEqual({
      success: true,
      data: {
        idUsuario: 42,
        nombre: credentials.nombre,
        email: credentials.email,
        idRol: 12,
        role: "organizador",
      },
    });
  });

  it("requiere una sesión válida", async () => {
    const response = await request(app).get("/api/auth/me");

    expect(response.status).toBe(401);
  });

  it("rechaza una sesión cuya cuenta ya no está activa", async () => {
    vi.stubEnv("JWT_SECRET", secret);
    vi.spyOn(User, "findByPk").mockResolvedValue(null);
    const token = jwt.sign({ idUsuario: 42 }, secret, { expiresIn: "1h" });

    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(401);
  });
});

describe("reCAPTCHA en registro e inicio de sesión", () => {
  let insert;

  beforeEach(() => {
    vi.stubEnv("JWT_SECRET", secret);
    vi.stubEnv("RECAPTCHA_SECRET_KEY", "secreto-de-recaptcha");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.spyOn(User, "findOne").mockResolvedValue(null);
    vi.spyOn(Role, "findOne").mockResolvedValue(
      Role.build({ idRol: 12, nombre: "participante" }),
    );
    insert = vi.spyOn(User.queryInterface, "insert");
    insert.mockImplementation(async (user) => {
      user.setDataValue("idUsuario", 42);
      return [user, 1];
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ success: true })),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("pide verificación en registro y login cuando el CAPTCHA está activo", async () => {
    const registration = await request(app)
      .post("/api/auth/register")
      .send(credentials);
    const login = await request(app).post("/api/auth/login").send({
      email: credentials.email,
      password: credentials.password,
    });

    expect(registration.status).toBe(400);
    expect(registration.body.message).toMatch(/verificación/);
    expect(login.status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it("registra un usuario cuando el token es válido", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({ ...credentials, recaptchaToken: "token-valido" });

    expect(response.status).toBe(201);
    expect(fetch).toHaveBeenCalledOnce();
    expect(insert).toHaveBeenCalledOnce();
  });
});
