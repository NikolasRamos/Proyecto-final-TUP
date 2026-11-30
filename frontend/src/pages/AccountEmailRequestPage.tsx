import { useRef, useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router";

import { requestAccountEmail } from "../api/auth.api";
import { ApiError } from "../api/client";
import { recaptchaEnabled } from "../auth/recaptcha";
import RecaptchaField, {
  type RecaptchaFieldHandle,
} from "../components/RecaptchaField";

export default function AccountEmailRequestPage({
  purpose,
}: {
  purpose: "verify" | "reset";
}) {
  const { state } = useLocation();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const captchaRef = useRef<RecaptchaFieldHandle>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    if (recaptchaEnabled && !captchaToken) {
      setError("Completá la verificación de que no sos un robot.");
      return;
    }

    const fields = new FormData(event.currentTarget);
    setError("");
    setSubmitting(true);
    try {
      setMessage(
        await requestAccountEmail(
          purpose,
          String(fields.get("email") ?? "").trim(),
          captchaToken,
        ),
      );
    } catch (failure) {
      captchaRef.current?.reset();
      setError(
        failure instanceof ApiError
          ? failure.message
          : "No pudimos conectarnos con el servidor. Volvé a intentar.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="app-shell auth-page">
      <header className="form-header">
        <h1>
          {purpose === "reset"
            ? "Recuperar contraseña"
            : "Reenviar verificación"}
        </h1>
      </header>
      <form
        className="form-card"
        onSubmit={handleSubmit}
        aria-busy={submitting}
      >
        {message ? (
          <p className="form-feedback feedback-success" role="status">
            {message}
          </p>
        ) : (
          <div className="auth-form-fields">
            <div className="form-field">
              <label htmlFor="account-email">Correo electrónico</label>
              <input
                id="account-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                defaultValue={
                  typeof state?.email === "string" ? state.email : ""
                }
                disabled={submitting}
              />
            </div>
            <RecaptchaField
              ref={captchaRef}
              id="account-email-recaptcha"
              onTokenChange={setCaptchaToken}
            />
          </div>
        )}
        {error && (
          <p className="form-feedback feedback-error" role="alert">
            {error}
          </p>
        )}
        <div className="form-actions">
          <Link className="secondary-link" to="/login">
            Iniciar sesión
          </Link>
          {!message && (
            <button
              className="primary-button"
              type="submit"
              disabled={submitting}
            >
              {submitting ? "Enviando…" : "Enviar enlace"}
            </button>
          )}
        </div>
      </form>
    </main>
  );
}
