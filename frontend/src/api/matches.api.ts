import type {
  ScoredMatchDecision,
  ScoredMatchResult,
} from "../../../shared/scored-match.ts";
import type {
  LeagueResult,
  LeagueResultDecision,
} from "../../../shared/league-results.ts";
import type {
  SwissTieBreak,
  SwissTieBreakDecision,
} from "../../../shared/swiss-standings.ts";
import type { TournamentModality } from "../types/tournament";
import { apiGet, apiPatch } from "./client";

type DrawEntrant = { id: number; name: string };
type DrawSlot = { kind: "match" | "bye" | "group" | "queue" };
type DrawSection<TSlot extends DrawSlot> = { title: string; slots: TSlot[] };

export type TournamentInitialDraw = {
  format: TournamentModality;
  createdAt: string;
  results?: ScoredMatchResult[];
  leagueResults?: LeagueResult[];
  swissTieBreaks?: SwissTieBreak[];
} & (
  | {
      teams: DrawEntrant[];
      sections: DrawSection<DrawSlot & { teamIds: number[] }>[];
    }
  | {
      participants: DrawEntrant[];
      sections: DrawSection<DrawSlot & { participantIds: number[] }>[];
    }
);

export function getTournamentInitialDraw(
  tournamentId: number,
  token?: string,
  signal?: AbortSignal,
) {
  return apiGet<{ data: TournamentInitialDraw | null }>(
    `/api/tournaments/${tournamentId}/draw`,
    { token, signal },
  );
}

export function updateTournamentMatchResult(
  tournamentId: number,
  decision: ScoredMatchDecision,
  token: string,
) {
  return apiPatch<{ data: TournamentInitialDraw }, ScoredMatchDecision>(
    `/api/tournaments/${tournamentId}/draw/results`,
    decision,
    token,
  );
}

export function updateLeagueResult(
  tournamentId: number,
  decision: LeagueResultDecision,
  token: string,
) {
  return apiPatch<{ data: TournamentInitialDraw }, LeagueResultDecision>(
    `/api/tournaments/${tournamentId}/draw/league-results`,
    decision,
    token,
  );
}

export function updateSwissTieBreak(
  tournamentId: number,
  decision: SwissTieBreakDecision,
  token: string,
) {
  return apiPatch<{ data: TournamentInitialDraw }, SwissTieBreakDecision>(
    `/api/tournaments/${tournamentId}/draw/swiss-tie-breaks`,
    decision,
    token,
  );
}
