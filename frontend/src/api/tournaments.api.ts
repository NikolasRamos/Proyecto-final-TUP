import type { PaginatedResponse } from "../types/api";
import type { TournamentDeadlineDecision } from "../../../shared/tournament-deadline.ts";
import type {
  CreateTournamentInput,
  CreateTournamentResponse,
  Tournament,
  TournamentModality,
  TournamentResponse,
  TournamentStatus,
  UpdateTournamentInput,
} from "../types/tournament";
import {
  apiDelete,
  apiDownload,
  apiGet,
  apiPatch,
  apiPost,
  apiPut,
  downloadList,
  type ListExportFormat,
} from "./client";

export interface ListTournamentsParams {
  mine?: boolean;
  archived?: boolean;
  search?: string;
  status?: TournamentStatus;
  modality?: TournamentModality;
  currentOnly?: boolean;
  page?: number;
  limit?: number;
  sortBy?: "createdAt" | "name" | "startDate";
  order?: "asc" | "desc";
}

function tournamentListUrl(
  {
    mine,
    archived,
    search,
    status,
    modality,
    currentOnly,
    sortBy,
    order,
  }: ListTournamentsParams,
  query: URLSearchParams,
  suffix = "",
) {
  if (search) {
    query.set("search", search);
  }

  if (status) {
    query.set("status", status);
  }

  if (modality) {
    query.set("modality", modality);
  }

  if (currentOnly) {
    query.set("currentOnly", "true");
  }

  if (sortBy) {
    query.set("sortBy", sortBy);
  }

  if (order) {
    query.set("order", order);
  }

  return `/api/tournaments${archived ? "/archived" : mine ? "/mine" : ""}${suffix}?${query}`;
}

export function listTournaments(
  { page = 1, limit = 5, ...filters }: ListTournamentsParams = {},
  token?: string,
) {
  const query = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  return apiGet<PaginatedResponse<Tournament>>(
    tournamentListUrl(filters, query),
    {
      token,
    },
  );
}

export function exportTournaments(
  filters: Omit<ListTournamentsParams, "page" | "limit">,
  format: ListExportFormat,
  token?: string,
) {
  return downloadList(
    tournamentListUrl(filters, new URLSearchParams({ format }), "/export"),
    format,
    token,
  );
}

export function createTournament(
  tournament: CreateTournamentInput,
  token: string,
) {
  return apiPost<CreateTournamentResponse, CreateTournamentInput>(
    "/api/tournaments",
    tournament,
    token,
  );
}

export function getTournament(tournamentId: number, token?: string) {
  return apiGet<{ data: Tournament }>(`/api/tournaments/${tournamentId}`, {
    token,
  });
}

export function updateTournament(
  tournamentId: number,
  tournament: UpdateTournamentInput,
  token: string,
) {
  return apiPut<TournamentResponse, UpdateTournamentInput>(
    `/api/tournaments/${tournamentId}`,
    tournament,
    token,
  );
}

export function deleteTournament(tournamentId: number, token: string) {
  return apiDelete<{ message: string }>(
    `/api/tournaments/${tournamentId}`,
    token,
  );
}

export function updateTournamentArchive(
  tournamentId: number,
  reason: string | null,
  token: string,
) {
  return apiPatch<TournamentResponse, { reason: string | null }>(
    `/api/tournaments/${tournamentId}/archive`,
    { reason },
    token,
  );
}

export function resolveTournamentDeadline(
  id: number,
  decision: TournamentDeadlineDecision,
  token: string,
) {
  return apiPatch<TournamentResponse, TournamentDeadlineDecision>(
    `/api/tournaments/${id}/deadline`,
    decision,
    token,
  );
}

export function updateTournamentStatus(
  tournamentId: number,
  status: TournamentStatus,
  token: string,
  expectedDrawRevision?: number,
) {
  return apiPatch<
    TournamentResponse,
    { status: TournamentStatus; expectedDrawRevision?: number }
  >(
    `/api/tournaments/${tournamentId}/status`,
    { status, expectedDrawRevision },
    token,
  );
}

export function downloadTournamentReport(tournamentId: number, token: string) {
  return apiDownload(`/api/tournaments/${tournamentId}/report`, token);
}
