import { QueryTypes } from "sequelize";

import {
  ACTIVE_TOURNAMENT_STATUSES,
  TOURNAMENT_TIME_ZONE,
  tournamentCalendarDate,
} from "../../shared/tournament-deadline.js";
import database from "../config/database.js";

const visibleEvents = `
  SELECT r.id AS request_id, r.team_id, t.name AS team_name, r.kind, r.status,
    CASE WHEN r.initiator_id = $userId THEN 'resolved' ELSE 'received' END AS event,
    CASE WHEN r.initiator_id = $userId THEN r.updated_at ELSE r.created_at END AS happened_at
  FROM team_membership_requests r JOIN teams t ON t.id = r.team_id
  WHERE (r.initiator_id = $userId AND r.status IN ('accepted', 'rejected'))
    OR (r.initiator_id <> $userId AND (
      (r.kind = 'request' AND t.captain_account_id = $userId)
      OR (r.kind = 'invitation' AND r.user_id = $userId)
    ))`;

export async function listNotifications(userId, { page, limit }) {
  const [result] = await database.query(
    `
    WITH visible AS (${visibleEvents}), inbox AS (
      SELECT v.request_id AS sort_id, v.happened_at, (receipt.read_at IS NOT NULL) AS is_read,
        jsonb_build_object(
          'requestId', v.request_id, 'teamId', v.team_id, 'teamName', v.team_name,
          'kind', v.kind, 'status', v.status, 'event', v.event
        ) AS payload
      FROM visible v
      LEFT JOIN team_notification_reads receipt
        ON receipt.request_id = v.request_id AND receipt.user_id = $userId AND receipt.event = v.event
      UNION ALL
      SELECT t.id, (t.end_date + 1)::timestamp AT TIME ZONE $timeZone, FALSE,
        jsonb_build_object(
          'kind', 'tournament_expired', 'tournamentId', t.id,
          'tournamentName', t.name, 'endDate', t.end_date
        )
      FROM tournaments AS t
      WHERE t.organizer_account_id = $userId AND t.is_archived = FALSE
        AND t.status = ANY($activeStatuses::text[]) AND t.end_date < $today::date
    ), numbered AS (
      SELECT *, ROW_NUMBER() OVER (ORDER BY happened_at DESC, sort_id DESC, payload->>'kind') AS position
      FROM inbox
    )
    SELECT COUNT(*)::int AS total, (COUNT(*) FILTER (WHERE NOT is_read))::int AS unread,
      COALESCE(jsonb_agg(payload || jsonb_build_object('createdAt', happened_at, 'isRead', is_read)
        ORDER BY position) FILTER (WHERE position > $offset::bigint AND position <= $offset::bigint + $limit::bigint), '[]'::jsonb) AS data
    FROM numbered
  `,
    {
      bind: {
        userId,
        limit,
        offset: (page - 1) * limit,
        activeStatuses: ACTIVE_TOURNAMENT_STATUSES,
        timeZone: TOURNAMENT_TIME_ZONE,
        today: tournamentCalendarDate(),
      },
      type: QueryTypes.SELECT,
    },
  );

  return {
    data: result.data,
    unread: result.unread,
    pagination: {
      page,
      limit,
      total: result.total,
      totalPages: Math.ceil(result.total / limit),
    },
  };
}

export async function markTeamNotificationRead(userId, requestId) {
  const [result] = await database.query(
    `
    WITH visible AS (${visibleEvents}), marked AS (
      INSERT INTO team_notification_reads (request_id, user_id, event)
      SELECT request_id, $userId, event FROM visible WHERE request_id = $requestId
      ON CONFLICT (request_id, user_id, event) DO NOTHING
    )
    SELECT EXISTS(SELECT 1 FROM visible WHERE request_id = $requestId) AS found
  `,
    { bind: { userId, requestId }, type: QueryTypes.SELECT },
  );
  return result.found;
}
