import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import pg from "pg";

const require = createRequire(import.meta.url);
const database = "tornex_e2e";
const password = randomBytes(18).toString("hex");

function docker(...args) {
  return execFileSync("docker", args, { encoding: "utf8" }).trim();
}

async function waitForPostgres(connectionString) {
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    const client = new pg.Client({
      connectionString,
      connectionTimeoutMillis: 1_000,
    });
    try {
      await client.connect();
      await client.query("SELECT 1");
      return;
    } catch {
      await delay(500);
    } finally {
      await client.end();
    }
  }
  throw new Error(
    "PostgreSQL de pruebas no arrancó dentro del tiempo esperado.",
  );
}

let container;
try {
  container = docker(
    "run",
    "--rm",
    "--detach",
    "--publish",
    "127.0.0.1::5432",
    "--env",
    `POSTGRES_USER=${database}`,
    "--env",
    `POSTGRES_DB=${database}`,
    "--env",
    `POSTGRES_PASSWORD=${password}`,
    "postgres:17-alpine",
  );
  const host = docker("port", container, "5432/tcp");
  const databaseUrl = `postgresql://${database}:${password}@${host}/${database}`;
  await waitForPostgres(databaseUrl);

  const env = {
    ...process.env,
    NODE_ENV: "test",
    DATABASE_URL: databaseUrl,
    DB_SSL: "false",
    E2E_DATABASE_URL: databaseUrl,
  };
  execFileSync(
    process.execPath,
    [
      require.resolve("sequelize-cli/lib/sequelize"),
      "db:migrate",
      "--env",
      "test",
      "--config",
      "backend/config/config.cjs",
      "--migrations-path",
      "backend/migrations",
    ],
    { env, stdio: "inherit" },
  );
  execFileSync(
    process.execPath,
    [require.resolve("@playwright/test/cli"), "test", ...process.argv.slice(2)],
    { env, stdio: "inherit" },
  );
} catch (error) {
  console.error(
    container
      ? "La ejecución E2E falló."
      : "Iniciá Docker antes de ejecutar las pruebas E2E.",
  );
  if (error.status == null) console.error(error.message);
  process.exitCode = error.status || 1;
} finally {
  if (container) docker("stop", "--time", "3", container);
}
