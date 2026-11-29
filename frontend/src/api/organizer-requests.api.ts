import type { PaginatedResponse } from "../types/api";
import { apiGet, apiPatch, apiPost } from "./client";

export type OrganizerRequestStatus = "pending" | "accepted" | "rejected";

export interface OrganizerRequest {
  id: number;
  userId: number;
  userName: string;
  userEmail?: string;
  message: string;
  status: OrganizerRequestStatus;
  createdAt?: string;
  reviewedAt?: string | null;
  reviewedByName?: string | null;
}

export type OrganizerRequestState = OrganizerRequestStatus | "none";

export interface ListOrganizerRequestsParams {
  status?: OrganizerRequestStatus;
  page?: number;
  limit?: number;
}

export function getMyOrganizerRequest(token: string, signal?: AbortSignal) {
  return apiGet<{ state: OrganizerRequestState }>(
    "/api/organizer-requests/mine",
    { token, signal },
  );
}

export function createOrganizerRequest(message: string, token: string) {
  return apiPost<{ data: OrganizerRequest }, { message: string }>(
    "/api/organizer-requests",
    { message },
    token,
  );
}

export function listOrganizerRequests(
  { status, page = 1, limit = 10 }: ListOrganizerRequestsParams = {},
  token: string,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (status) query.set("status", status);

  return apiGet<PaginatedResponse<OrganizerRequest>>(
    `/api/organizer-requests?${query.toString()}`,
    { token, signal },
  );
}

export function decideOrganizerRequest(
  requestId: number,
  status: "accepted" | "rejected",
  token: string,
) {
  return apiPatch<
    { data: OrganizerRequest },
    { status: "accepted" | "rejected" }
  >(`/api/organizer-requests/${requestId}`, { status }, token);
}
