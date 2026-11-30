import { afterEach, describe, expect, it, vi } from "vitest";

import {
  isRecaptchaEnabled,
  verifyRecaptcha,
} from "../services/recaptcha.service.js";

describe("servicio de verificación de reCAPTCHA", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("acepta un token verificado por Google", async () => {
    vi.stubEnv("RECAPTCHA_SECRET_KEY", "secreto-de-prueba");
    const verify = vi
      .fn()
      .mockResolvedValue(Response.json({ success: true }));
    vi.stubGlobal("fetch", verify);

    expect(isRecaptchaEnabled()).toBe(true);
    expect(await verifyRecaptcha("token-valido")).toBe(true);
    expect(verify).toHaveBeenCalledWith(
      "https://www.google.com/recaptcha/api/siteverify",
      expect.objectContaining({
        method: "POST",
        body: expect.any(URLSearchParams),
      }),
    );
    const body = verify.mock.calls[0][1].body;
    expect(body.get("secret")).toBe("secreto-de-prueba");
    expect(body.get("response")).toBe("token-valido");
  });

  it("rechaza un token inválido y un fallo de red", async () => {
    vi.stubEnv("RECAPTCHA_SECRET_KEY", "secreto-de-prueba");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({ success: false })),
    );
    expect(await verifyRecaptcha("token-invalido")).toBe(false);

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("sin red")));
    expect(await verifyRecaptcha("token-valido")).toBe(false);
  });

  it("omite la verificación cuando no hay secreto configurado", async () => {
    vi.stubEnv("RECAPTCHA_SECRET_KEY", "");
    const verify = vi.fn();
    vi.stubGlobal("fetch", verify);

    expect(isRecaptchaEnabled()).toBe(false);
    expect(await verifyRecaptcha("")).toBe(true);
    expect(verify).not.toHaveBeenCalled();
  });
});
