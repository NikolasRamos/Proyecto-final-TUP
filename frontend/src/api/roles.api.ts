import { apiGet } from "./client";

export interface Role {
  idRol: number;
  nombre: string;
}

export function listRoles(signal?: AbortSignal) {
  return apiGet<{ success: boolean; data: Role[] }>("/api/roles", { signal });
}
