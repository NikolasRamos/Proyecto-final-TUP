import { apiDelete, apiGet, apiPut } from "./client";

export interface IndividualRegistrationSummary {
  count: number;
  isRegistered: boolean;
  participants?: { id: number; name: string }[];
}

type RegistrationResponse = { data: IndividualRegistrationSummary };

function registrationPath(id: number) {
  return `/api/tournaments/${id}/individual-registrations`;
}

export function getIndividualRegistrations(
  id: number,
  token?: string,
  signal?: AbortSignal,
) {
  return apiGet<RegistrationResponse>(registrationPath(id), { token, signal });
}

export function setIndividualRegistration(
  id: number,
  registered: boolean,
  token: string,
) {
  const path = `${registrationPath(id)}/me`;
  return registered
    ? apiPut<RegistrationResponse, Record<string, never>>(path, {}, token)
    : apiDelete<RegistrationResponse>(path, token);
}
