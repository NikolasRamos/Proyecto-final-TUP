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
type AccountEmailPurpose = "verify" | "reset";

const accountEmailPaths = {
  verify: { request: "resend-verification", complete: "verify-email" },
  reset: { request: "forgot-password", complete: "reset-password" },
};

export async function register(details: Registration, recaptchaToken?: string) {
  const body: WithRecaptcha<Registration> = recaptchaToken
    ? { ...details, recaptchaToken }
    : details;
  const response = await apiPost<
    { data: { email: string; requiresEmailVerification?: boolean } },
    WithRecaptcha<Registration>
  >("/api/auth/register", body);
  return response.data;
}

export async function requestAccountEmail(
  purpose: AccountEmailPurpose,
  email: string,
  recaptchaToken?: string,
) {
  const body = recaptchaToken ? { email, recaptchaToken } : { email };
  const response = await apiPost<{ message: string }, typeof body>(
    `/api/auth/${accountEmailPaths[purpose].request}`,
    body,
  );
  return response.message;
}

export async function completeAccountEmail(
  purpose: AccountEmailPurpose,
  token: string,
  password: string,
) {
  const body = { token, password };
  const response = await apiPost<{ message: string }, typeof body>(
    `/api/auth/${accountEmailPaths[purpose].complete}`,
    body,
  );
  return response.message;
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
