// @vitest-environment jsdom

import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getCurrentSession } from "./api/auth.api";
import AuthProvider from "./auth/AuthProvider";
import { rolesChangedKey, useAuthSession } from "./auth/auth-session";
import type { SessionUser } from "./types/auth";

vi.mock("./api/auth.api", () => ({
  getCurrentSession: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
}));

const participant: SessionUser = {
  idUsuario: 1,
  nombre: "Niko",
  email: "niko@example.test",
  idRol: 3,
  role: "participante",
};

const organizer: SessionUser = {
  ...participant,
  idRol: 2,
  role: "organizador",
};

function SessionProbe() {
  const { session } = useAuthSession();
  return (
    <div data-testid="sesion">
      {session.status === "signedIn" ? session.user.role : session.status}
    </div>
  );
}

async function renderSession() {
  await act(async () => {
    render(
      <AuthProvider>
        <SessionProbe />
      </AuthProvider>,
    );
  });
}

describe("AuthProvider", () => {
  beforeEach(() => {
    vi.mocked(getCurrentSession).mockReset();
    window.sessionStorage.clear();
    window.localStorage.clear();
    window.sessionStorage.setItem("gestion-torneos.session", "token-de-prueba");
  });

  it("actualiza el rol al volver a la pestaña", async () => {
    vi.mocked(getCurrentSession)
      .mockResolvedValueOnce(participant)
      .mockResolvedValueOnce(organizer);

    await renderSession();
    expect(screen.getByTestId("sesion")).toHaveTextContent("participante");

    act(() => {
      window.dispatchEvent(new Event("focus"));
    });

    expect(await screen.findByText("organizador")).toBeInTheDocument();
  });

  it("actualiza el rol cuando otra pestaña aprueba la solicitud", async () => {
    vi.mocked(getCurrentSession)
      .mockResolvedValueOnce(participant)
      .mockResolvedValueOnce(organizer);

    await renderSession();
    expect(screen.getByTestId("sesion")).toHaveTextContent("participante");

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", { key: rolesChangedKey }),
      );
    });

    expect(await screen.findByText("organizador")).toBeInTheDocument();
  });
});
