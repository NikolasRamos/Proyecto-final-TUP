import type { PaginatedResponse } from "../types/api";
import { apiGet } from "./client";

export type RankingCategory = "players" | "teams" | "team-players";

export interface RankingEntry {
  id: number;
  name: string;
  rank: number;
  titles: number;
}

export function listRanking(
  category: RankingCategory,
  search: string,
  page: number,
  signal: AbortSignal,
) {
  const query = new URLSearchParams({ category, page: String(page) });
  if (search) query.set("search", search);
  return apiGet<PaginatedResponse<RankingEntry>>(`/api/ranking?${query}`, {
    signal,
  });
}
