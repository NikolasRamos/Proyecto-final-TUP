import { randomBytes } from "node:crypto";
import { createServer } from "node:http";

import react from "@vitejs/plugin-react";
import { createServer as createVite } from "vite";

import { admin, baseURL, participant, recoveryAccount } from "./settings.js";

const testDatabase =
  process.env.E2E_DATABASE_URL && new URL(process.env.E2E_DATABASE_URL);
if (
  testDatabase?.hostname !== "127.0.0.1" ||
  testDatabase.pathname !== "/tornex_e2e"
) {
  throw new Error("Iniciá el servidor de pruebas mediante npm run test:e2e.");
}

Object.assign(process.env, {
  DATABASE_URL: testDatabase.href,
  DB_SSL: "false",
  JWT_SECRET: randomBytes(32).toString("hex"),
  RECAPTCHA_SECRET_KEY: "",
  VITE_RECAPTCHA_SITE_KEY: "",
  RESEND_API_KEY: "re_e2e",
  RESEND_FROM_EMAIL: "notificaciones@tornex.test",
  APP_PUBLIC_URL: baseURL,
  CORS_ORIGIN: baseURL,
});

const outbox = [];
const originalFetch = globalThis.fetch;
globalThis.fetch = (url, options) => {
  if (url === "https://api.resend.com/emails" && options?.method === "POST") {
    outbox.push(JSON.parse(options.body));
    return Promise.resolve(Response.json({ id: String(outbox.length) }));
  }
  return originalFetch(url, options);
};

const { default: app } = await import("../backend/app.js");
const { default: database } = await import("../backend/config/database.js");
const { default: Role } = await import("../backend/models/role.js");
const { default: User } = await import("../backend/models/user.js");
const { ensureRoles } = await import("../backend/seeders/roles.cjs").then(
  ({ default: seed }) => seed,
);

await ensureRoles(database.getQueryInterface());
const roles = new Map(
  (await Role.findAll()).map((role) => [role.nombre, role.idRol]),
);
for (const { name, email, password, role } of [
  admin,
  participant,
  recoveryAccount,
]) {
  await User.create({ nombre: name, email, password, idRol: roles.get(role) });
}

const vite = await createVite({
  root: "frontend",
  configFile: false,
  envDir: false,
  plugins: [react()],
  server: { middlewareMode: true, ws: false },
  appType: "spa",
});

const origin = new URL(baseURL);
const server = createServer((request, response) => {
  const url = new URL(request.url, origin);
  if (url.pathname === "/__e2e/mail" && request.method === "GET") {
    const email = url.searchParams.get("email");
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify(outbox.filter(({ to }) => to.includes(email))));
  } else if (url.pathname.startsWith("/api/")) {
    app(request, response);
  } else {
    vite.middlewares(request, response);
  }
});
server.listen(Number(origin.port), origin.hostname);
