import { expect, test } from "@playwright/test";

import { admin } from "./settings.js";

test("La bandeja y la página de notificaciones muestran avisos largos en celular y escritorio", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const teamName = "LigaDeLosEquiposConNombresLargosSinEspacios".repeat(2);
  const notices = Array.from({ length: 8 }, (_, index) => ({
    requestId: index + 1,
    teamId: index + 1,
    teamName: index === 0 ? teamName : `Equipo ${index + 1}`,
    kind: "invitation",
    status: "pending",
    event: "received",
    createdAt: "2026-12-04T12:00:00Z",
    isRead: false,
  }));
  await page.route("**/api/notifications?page=1", (route) =>
    route.fulfill({
      json: {
        data: notices,
        unread: notices.length,
        pagination: {
          page: 1,
          limit: 10,
          total: notices.length,
          totalPages: 1,
        },
      },
    }),
  );

  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(admin.email);
  await page.getByLabel("Contraseña", { exact: true }).fill(admin.password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  const bell = page.getByRole("button", { name: /Notificaciones/ });
  const tray = page.getByRole("region", { name: "Notificaciones recientes" });
  await bell.click();
  const message = tray.getByText(`Te invitaron a formar parte de ${teamName}.`);
  const allNotifications = tray.getByRole("link", {
    name: "Ver todas las notificaciones",
  });
  await expect(message).toBeVisible();

  for (const viewport of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 667, height: 375 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(tray).toBeInViewport({ ratio: 1 });
    await expect(allNotifications).toBeInViewport({ ratio: 1 });
    const messageSize = await message.evaluate((element) => ({
      visible: [element.clientWidth, element.clientHeight],
      content: [element.scrollWidth, element.scrollHeight],
    }));
    expect(messageSize.visible).toEqual(messageSize.content);
  }

  await page.setViewportSize({ width: 320, height: 568 });
  const lastNotice = tray.getByRole("link", { name: /Equipo 8/ });
  await lastNotice.scrollIntoViewIfNeeded();
  await expect(lastNotice).toBeInViewport();
  await allNotifications.click();
  await expect(page).toHaveURL("/notifications");
  const inbox = page.getByRole("main");
  await expect(inbox.getByRole("link", { name: teamName })).toBeInViewport();
  expect(
    await page
      .locator(":root")
      .evaluate((element) => element.scrollWidth === element.clientWidth),
  ).toBe(true);
});
