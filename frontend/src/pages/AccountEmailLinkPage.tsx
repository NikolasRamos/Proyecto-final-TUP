import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";

import { completeAccountEmail } from "../api/auth.api";
import { ApiError } from "../api/client";
import { useAuthSession } from "../auth/auth-session";

export default function AccountEmailLinkPage({
  purpose,
}: {
  purpose: "verify" | "reset";
}) {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const { signOut } = useAuthSession();
  const token = new URLSearchParams(hash.slice(1)).get("token");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const reset = purpose === "reset";
  const requestPath = reset ? "/forgot-password" : "/resend-verification";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !token) return;
    const fields = new FormData(event.currentTarget);
    const password = String(fields.get("password") ?? "");
    if (reset && password !== fields.get("confirmation")) {
      setError("Las contraseñas deben coincidir.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      const message = await completeAccountEmail(purpose, token, password);
      if (reset) signOut();
      navigate("/login", { replace: true, state: { accountMessage: message } });
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : "No pudimos conectarnos con el servidor. Volvé a intentar.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (!token) return <Navigate to={requestPath} replace />;

  return (
    <main className="app-shell auth-page">
      <header className="form-header">
        <h1>
          {reset
            ? "Elegir una contraseña nueva"
            : "Confirmar correo electrónico"}
        </h1>
      </header>
      <form
        className="form-card"
        onSubmit={handleSubmit}
        aria-busy={submitting}
      >
        <div className="auth-form-fields">
          <div className="form-field">
            <label htmlFor="account-password">
              {reset
                ? "Contraseña nueva"
                : "Contraseña que elegiste al registrarte"}
            </label>
            <input
              id="account-password"
              name="password"
              type="password"
              autoComplete={reset ? "new-password" : "current-password"}
              required
              minLength={8}
              maxLength={72}
              disabled={submitting}
            />
          </div>
          {reset && (
            <div className="form-field">
              <label htmlFor="confirm-password">Repetir contraseña</label>
              <input
                id="confirm-password"
                name="confirmation"
                type="password"
                autoComplete="new-password"
                required
                disabled={submitting}
              />
            </div>
          )}
        </div>
        {error && (
          <p className="form-feedback feedback-error" role="alert">
            {error}
          </p>
        )}
        <div className="form-actions">
          <Link className="secondary-link" to={requestPath}>
            Solicitar otro enlace
          </Link>
          <button
            className="primary-button"
            type="submit"
            disabled={submitting}
          >
            {submitting
              ? "Confirmando…"
              : reset
                ? "Guardar contraseña"
                : "Confirmar correo"}
          </button>
        </div>
      </form>
    </main>
  );
}
