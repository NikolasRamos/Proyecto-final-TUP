export const SWISS_SCHEDULE_REASON_LIMIT = 500;

type MatchReference = {
  roundIndex: number;
  matchIndex: number;
};

export interface SwissScheduleEntry extends MatchReference {
  scheduledAt: string;
  revision: number;
  reason?: string;
  updatedBy?: number;
  updatedAt?: string;
}

export interface SwissScheduleDecision extends MatchReference {
  entrantIds: [number, number];
  scheduledAt: string;
  expectedRevision: number;
  reason: string;
}
