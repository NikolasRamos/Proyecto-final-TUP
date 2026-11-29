import type {
  KnockoutDecision,
  KnockoutResult,
} from "../../../shared/knockout-bracket.ts";
import type { TournamentModality } from "../types/tournament";
import { apiGet, apiPatch } from "./client";

type DrawEntrant = { id: number; name: string };
type DrawSlot = { kind: "match" | "bye" | "group" | "queue" };
type DrawSection<TSlot extends DrawSlot> = { title: string; slots: TSlot[] };

export type TournamentInitialDraw = {
  format: TournamentModality;
  createdAt: string;
  results?: KnockoutResult[];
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

export function updateKnockoutResult(
  tournamentId: number,
  decision: KnockoutDecision,
  token: string,
) {
  return apiPatch<{ data: TournamentInitialDraw }, KnockoutDecision>(
    `/api/tournaments/${tournamentId}/draw/results`,
    decision,
    token,
  );
}
