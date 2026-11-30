import type { SessionUser } from "../types/auth";
import { apiGet, apiPost } from "./client";

interface Credentials {
  email: string;
  password: string;
}

interface Registration extends Credentials {
  nombre: string;
}

type WithRecaptcha<T> = T & { recaptchaToken?: string };

export async function register(
  details: Registration,
  recaptchaToken?: string,
): Promise<string> {
  const body: WithRecaptcha<Registration> = recaptchaToken
    ? { ...details, recaptchaToken }
    : details;
  const response = await apiPost<
    { data: { email: string } },
    WithRecaptcha<Registration>
  >("/api/auth/register", body);
  return response.data.email;
}

export async function login(
  credentials: Credentials,
  recaptchaToken?: string,
): Promise<string> {
  const body: WithRecaptcha<Credentials> = recaptchaToken
    ? { ...credentials, recaptchaToken }
    : credentials;
  const response = await apiPost<{ token: string }, WithRecaptcha<Credentials>>(
    "/api/auth/login",
    body,
  );
  return response.token;
}

export async function getCurrentSession(
  token: string,
  signal?: AbortSignal,
): Promise<SessionUser> {
  const response = await apiGet<{ data: SessionUser }>("/api/auth/me", {
    token,
    cache: "no-store",
    signal,
  });
  return response.data;
}
