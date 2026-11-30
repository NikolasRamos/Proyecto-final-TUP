import { useEffect, useState, type ReactNode } from "react";

import { getCurrentSession, login } from "../api/auth.api";
import { ApiError } from "../api/client";
import {
  AuthContext,
  rolesChangedKey,
  type SessionState,
} from "./auth-session";

const sessionKey = "gestion-torneos.session";

function initialSession(): SessionState {
  try {
    const token = window.sessionStorage.getItem(sessionKey);
    if (token) return { status: "checking", token };
  } catch {
    // La sesión puede funcionar en memoria si el navegador bloquea el almacenamiento.
  }

  return { status: "signedOut" };
}

function rememberSession(token: string | null) {
  try {
    if (token) window.sessionStorage.setItem(sessionKey, token);
    else window.sessionStorage.removeItem(sessionKey);
  } catch {
    // La sesión en memoria sigue disponible.
  }
}

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState>(initialSession);

  useEffect(() => {
    if (session.status !== "checking") return;

    const { token } = session;
    const request = new AbortController();

    void getCurrentSession(token, request.signal).then(
      (user) => {
        if (!request.signal.aborted) {
          setSession({ status: "signedIn", token, user });
        }
      },
      (error: unknown) => {
        if (request.signal.aborted) return;

        if (error instanceof ApiError && [401, 403].includes(error.status)) {
          rememberSession(null);
          setSession({ status: "signedOut" });
        } else {
          setSession({ status: "unavailable", token });
        }
      },
    );

    return () => request.abort();
  }, [session]);

  useEffect(() => {
    if (session.status !== "signedIn") return;

    const { token, user } = session;
    const request = new AbortController();

    async function refreshSession() {
      try {
        const current = await getCurrentSession(token, request.signal);
        if (request.signal.aborted) return;
        if (current.role === user.role && current.idRol === user.idRol) return;
        setSession({ status: "signedIn", token, user: current });
      } catch (error) {
        if (request.signal.aborted) return;
        if (error instanceof ApiError && [401, 403].includes(error.status)) {
          rememberSession(null);
          setSession({ status: "signedOut" });
        }
      }
    }

    function handleFocus() {
      void refreshSession();
    }

    function handleVisibility() {
      if (document.visibilityState === "visible") void refreshSession();
    }

    function handleStorage(event: StorageEvent) {
      if (event.key === rolesChangedKey) void refreshSession();
    }

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("storage", handleStorage);

    return () => {
      request.abort();
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("storage", handleStorage);
    };
  }, [session]);

  async function signIn(
    email: string,
    password: string,
    recaptchaToken?: string,
  ) {
    const token = await login({ email, password }, recaptchaToken);
    const user = await getCurrentSession(token);
    rememberSession(token);
    setSession({ status: "signedIn", token, user });
  }

  function signOut() {
    rememberSession(null);
    setSession({ status: "signedOut" });
  }

  function retry() {
    setSession((current) =>
      current.status === "unavailable"
        ? { status: "checking", token: current.token }
        : current,
    );
  }

  return (
    <AuthContext.Provider value={{ session, signIn, signOut, retry }}>
      {children}
    </AuthContext.Provider>
  );
}
