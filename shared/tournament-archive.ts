export const MAX_TOURNAMENT_ARCHIVE_REASON_LENGTH = 500;

export interface TournamentArchiveRecord {
  archivedAt: string;
  administratorId: number;
  reason: string;
}
