import { expect, test } from "@playwright/test";

import { admin } from "./settings.js";

async function login(request, { email, password }) {
  const response = await request.post("/api/auth/login", {
    data: { email, password },
  });
  await expect(response).toBeOK();
  return { Authorization: `Bearer ${(await response.json()).token}` };
}

async function registerPlayer(request, tournament, index) {
  const email = `llave-${index}@tornex.test`;
  const password = "ClaveLlaveE2E123";
  const registration = await request.post("/api/auth/register", {
    data: { nombre: `Jugador de llave ${index}`, email, password },
  });
  expect(registration.status()).toBe(201);

  const inbox = await request.get("/__e2e/mail", { params: { email } });
  await expect(inbox).toBeOK();
  const [message] = await inbox.json();
  const link = new URL(
    message.text.split("\n").find((line) => line.includes("/verify-email#")),
  );
  const verification = await request.post("/api/auth/verify-email", {
    data: {
      password,
      token: new URLSearchParams(link.hash.slice(1)).get("token"),
    },
  });
  await expect(verification).toBeOK();
  const headers = await login(request, { email, password });
  const entry = await request.put(`${tournament}/individual-registrations/me`, {
    headers,
  });
  await expect(entry).toBeOK();
  return headers;
}

test("Ajusta una llave real antes de iniciar y conserva la nueva posición del pase libre", async ({
  page,
  request,
}) => {
  const headers = await login(request, admin);
  const created = await request.post("/api/tournaments", {
    headers,
    data: {
      name: "Eliminación simple E2E",
      modality: "single_elimination",
      isTeamTournament: false,
      maxParticipants: 4,
      minTeamMembers: null,
      maxTeamMembers: null,
      registrationDeadline: "2099-01-01",
      startDate: "2099-01-02",
      endDate: "2099-01-03",
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  const {
    data: { id },
  } = await created.json();
  const tournament = `/api/tournaments/${id}`;
  const opened = await request.patch(`${tournament}/status`, {
    headers,
    data: { status: "open" },
  });
  await expect(opened).toBeOK();
  for (const index of [1, 2]) await registerPlayer(request, tournament, index);
  const thirdPlayer = await registerPlayer(request, tournament, 3);

  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(admin.email);
  await page.getByLabel("Contraseña", { exact: true }).fill(admin.password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(
    page.getByRole("button", { name: "Cerrar sesión" }),
  ).toBeVisible();
  await page.goto(`/tournaments/${id}`);
  await page
    .getByRole("button", { name: "Cerrar inscripciones y sortear" })
    .click();
  await expect(page).toHaveURL(`/tournaments/${id}/matches`);
  const withdrawal = await request.delete(
    `${tournament}/individual-registrations/me`,
    { headers: thirdPlayer },
  );
  expect(withdrawal.status()).toBe(409);

  const initialResponse = await request.get(`${tournament}/draw`);
  await expect(initialResponse).toBeOK();
  const { data: initial } = await initialResponse.json();
  const slots = initial.sections[0].slots;
  const [byeId] = slots.find((slot) => slot.kind === "bye").participantIds;
  const [matchId] = slots.find((slot) => slot.kind === "match").participantIds;
  await page.getByLabel("Primera posición").selectOption(String(byeId));
  await page.getByLabel("Segunda posición").selectOption(String(matchId));
  await page.getByRole("button", { name: "Intercambiar posiciones" }).click();
  await expect(page.getByText("Sorteo ajustado manualmente")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Cargar marcador/ }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Confirmar llave e iniciar" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Iniciar torneo" })
    .click();
  await expect(
    page.getByRole("button", { name: /^Cargar marcador/ }),
  ).toBeVisible();

  const afterStart = await request.get(`${tournament}/draw`);
  await expect(afterStart).toBeOK();
  const { data: final } = await afterStart.json();
  expect(
    final.sections[0].slots.find((slot) => slot.kind === "bye").participantIds,
  ).toEqual([matchId]);
  const lateSwap = await request.patch(`${tournament}/draw/knockout-seeds`, {
    headers,
    data: { entrantIds: [byeId, matchId], expectedRevision: 1 },
  });
  expect(lateSwap.status()).toBe(409);
});
