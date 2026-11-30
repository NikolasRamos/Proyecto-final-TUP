// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";

import App from "./App";

function renderRoute(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

afterEach(() => vi.unstubAllGlobals());

it("solicita la recuperación desde el login y muestra una respuesta genérica", async () => {
  const message = "Si encontramos tu cuenta, recibirás un enlace.";
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ message }, { status: 202 }));
  vi.stubGlobal("fetch", fetchMock);
  const user = userEvent.setup();
  renderRoute("/login");

  await user.click(screen.getByRole("link", { name: "Olvidé mi contraseña" }));
  await user.type(
    screen.getByLabelText("Correo electrónico"),
    "prueba@example.test",
  );
  await user.click(screen.getByRole("button", { name: "Enviar enlace" }));

  expect(await screen.findByRole("status")).toHaveTextContent(message);
  expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
    "/api/auth/forgot-password",
    expect.objectContaining({
      method: "POST",
      body: '{"email":"prueba@example.test"}',
    }),
  );
});

it("envía el token del enlace junto con la contraseña confirmada", async () => {
  const message = "Tu contraseña se actualizó. Ya podés iniciar sesión.";
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ message }));
  vi.stubGlobal("fetch", fetchMock);
  const user = userEvent.setup();
  const token = "a".repeat(43);
  renderRoute(`/reset-password#token=${token}`);

  await user.type(screen.getByLabelText("Contraseña nueva"), "NuevaClave42");
  await user.type(screen.getByLabelText("Repetir contraseña"), "Distinta42");
  await user.click(screen.getByRole("button", { name: "Guardar contraseña" }));
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Las contraseñas deben coincidir",
  );
  expect(fetchMock).not.toHaveBeenCalled();

  await user.clear(screen.getByLabelText("Repetir contraseña"));
  await user.type(screen.getByLabelText("Repetir contraseña"), "NuevaClave42");
  await user.click(screen.getByRole("button", { name: "Guardar contraseña" }));
  expect(await screen.findByRole("status")).toHaveTextContent(message);
  expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
    "/api/auth/reset-password",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ token, password: "NuevaClave42" }),
    }),
  );
});
