export type MatchScore = [number, number];
export const MAX_MATCH_SCORE = 2_147_483_647;
export const MAX_TIE_BREAK_REASON_LENGTH = 500;

export interface ScoredMatchResult {
  roundIndex: number;
  matchIndex: number;
  winnerId: number;
  score?: MatchScore;
  tieBreakReason?: string;
}

export type ScoredMatchDecision = {
  roundIndex: number;
  matchIndex: number;
  expectedWinnerId: number | null;
  entrantIds: [number, number];
} & (
  | { winnerId: null }
  | { winnerId: number; score: MatchScore; tieBreakReason?: string }
);

export function scoreWinner(ids: [number, number], [left, right]: MatchScore) {
  if (left === right) return null;
  return ids[left > right ? 0 : 1];
}
