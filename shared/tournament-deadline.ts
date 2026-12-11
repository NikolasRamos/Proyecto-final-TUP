export const TOURNAMENT_TIME_ZONE = "America/Argentina/Buenos_Aires";

export const ACTIVE_TOURNAMENT_STATUSES = Object.freeze([
  "open",
  "preparing",
  "in_progress",
]);

export type TournamentDeadlineDecision =
  | { action: "extend"; expectedEndDate: string; endDate: string }
  | { action: "close"; expectedEndDate: string };

const calendarDate = new Intl.DateTimeFormat("en", {
  timeZone: TOURNAMENT_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function tournamentCalendarDate(now = new Date()) {
  const parts = Object.fromEntries(
    calendarDate.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function tournamentDeadlinePassed(
  tournament: { status: string; endDate: string },
  today = tournamentCalendarDate(),
) {
  return (
    ACTIVE_TOURNAMENT_STATUSES.includes(tournament.status) &&
    tournament.endDate < today
  );
}
