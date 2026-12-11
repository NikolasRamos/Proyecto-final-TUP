import { QueryTypes } from "sequelize";

import { tournamentCalendarDate } from "../../shared/tournament-deadline.js";
import database from "../config/database.js";

export async function listTournamentOccupancy(page, limit) {
  const rows = await database.query(
    `SELECT
      t.id,
      t.name,
      t.is_team_tournament AS "isTeamTournament",
      t.max_participants AS "maxParticipants",
      CASE WHEN t.is_team_tournament THEN (
        SELECT COUNT(*)::integer
        FROM tournament_registrations AS r
        WHERE r.tournament_id = t.id AND r.status = 'registered'
      ) ELSE (
        SELECT COUNT(*)::integer
        FROM tournament_individual_registrations AS r
        JOIN usuario AS account
          ON account."idUsuario" = r.user_id AND account."deletedAt" IS NULL
        WHERE r.tournament_id = t.id AND r.status = 'registered'
      ) END AS "registrationCount"
    FROM (
      SELECT id, name, is_team_tournament, max_participants, registration_deadline
      FROM tournaments
      WHERE status = 'open' AND is_archived = FALSE AND end_date >= $today::date
      ORDER BY registration_deadline ASC, id ASC
      LIMIT $take OFFSET $offset
    ) AS t
    ORDER BY t.registration_deadline ASC, t.id ASC`,
    {
      bind: {
        take: limit + 1,
        offset: (page - 1) * limit,
        today: tournamentCalendarDate(),
      },
      type: QueryTypes.SELECT,
    },
  );

  return { data: rows.slice(0, limit), hasMore: rows.length > limit };
}
