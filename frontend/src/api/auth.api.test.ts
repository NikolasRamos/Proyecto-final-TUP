// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";

import { login, register } from "./auth.api";

const credentials = { email: "niko@example.test", password: "UnaClave42" };

describe("auth.api con reCAPTCHA", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("envía el token de reCAPTCHA en el registro cuando está disponible", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      Response.json({ data: { email: credentials.email } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await register(
      { ...credentials, nombre: "Niko" },
      "token-de-recaptcha",
    );

    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      ...credentials,
      nombre: "Niko",
      recaptchaToken: "token-de-recaptcha",
    });
  });

  it("envía el token de reCAPTCHA en el inicio de sesión", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => Response.json({ token: "jwt" }));
    vi.stubGlobal("fetch", fetchMock);

    await login(credentials, "token-de-recaptcha");

    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      ...credentials,
      recaptchaToken: "token-de-recaptcha",
    });
  });

  it("omite el campo cuando el CAPTCHA está desactivado", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => Response.json({ token: "jwt" }));
    vi.stubGlobal("fetch", fetchMock);

    await login(credentials);

    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual(
      credentials,
    );
  });
});
