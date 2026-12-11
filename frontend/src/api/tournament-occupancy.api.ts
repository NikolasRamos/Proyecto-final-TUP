import { apiGet } from "./client";

export interface TournamentOccupancy {
  id: number;
  name: string;
  isTeamTournament: boolean;
  maxParticipants: number;
  registrationCount: number;
}

export interface TournamentOccupancyPage {
  data: TournamentOccupancy[];
  hasMore: boolean;
}

export function getTournamentOccupancy(page: number, signal?: AbortSignal) {
  return apiGet<TournamentOccupancyPage>(
    `/api/tournaments/occupancy?page=${page}`,
    { signal },
  );
}
