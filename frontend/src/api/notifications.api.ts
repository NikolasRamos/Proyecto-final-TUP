import { apiGet, apiPatch } from "./client";
import type { MembershipStatus } from "./team-memberships.api";
import type { PaginatedResponse } from "../types/api";

export interface TeamNotification {
  requestId: number;
  teamId: number;
  teamName: string;
  kind: "request" | "invitation";
  status: MembershipStatus;
  event: "received" | "resolved";
  createdAt: string;
  isRead: boolean;
}

interface TournamentDeadlineNotification {
  kind: "tournament_expired";
  tournamentId: number;
  tournamentName: string;
  endDate: string;
  createdAt: string;
  isRead: false;
}

export type Notification = TeamNotification | TournamentDeadlineNotification;

export function notificationKey(notification: Notification) {
  return notification.kind === "tournament_expired"
    ? `tournament-${notification.tournamentId}`
    : `team-request-${notification.requestId}`;
}

export type NotificationPage = PaginatedResponse<Notification> & {
  unread: number;
};

export function listNotifications(
  page: number,
  token: string,
  signal: AbortSignal,
) {
  return apiGet<NotificationPage>(`/api/notifications?page=${page}`, {
    token,
    signal,
  });
}

export function markNotificationRead(requestId: number, token: string) {
  return apiPatch<{ data: { isRead: true } }, Record<string, never>>(
    `/api/notifications/${requestId}/read`,
    {},
    token,
  );
}
