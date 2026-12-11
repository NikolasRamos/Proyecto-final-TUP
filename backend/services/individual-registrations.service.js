import TournamentIndividualRegistration from "../models/TournamentIndividualRegistration.js";
import { withLockedTournament } from "./tournament-transaction.js";
import { getUserNamesByIds } from "./user-names.service.js";

export async function listActiveIndividualRegistrations(
  tournamentId,
  transaction,
) {
  const registrations = await TournamentIndividualRegistration.findAll({
    attributes: ["id", "userId", "createdAt"],
    where: { tournamentId, status: "registered" },
    order: [["id", "ASC"]],
    transaction,
    raw: true,
  });
  const names = await getUserNamesByIds(
    registrations.map(({ userId }) => userId),
    { transaction },
  );
  return registrations
    .filter(({ userId }) => names.has(userId))
    .map(({ id, userId, createdAt }) => ({
      id,
      userId,
      createdAt,
      name: names.get(userId),
    }));
}

export function changeIndividualRegistration(tournamentId, userId, nextStatus) {
  return withLockedTournament(tournamentId, async (tournament, transaction) => {
    if (["preparing", "in_progress"].includes(tournament.status))
      return { outcome: "closed" };
    if (tournament.status !== "open") return { outcome: "not_found" };
    if (tournament.isTeamTournament) return { outcome: "team_tournament" };

    const entries = await listActiveIndividualRegistrations(
      tournamentId,
      transaction,
    );
    const isRegistered = entries.some((entry) => entry.userId === userId);
    if (
      nextStatus === "registered" &&
      !isRegistered &&
      entries.length >= tournament.maxParticipants
    ) {
      return { outcome: "full" };
    }

    const where = { tournamentId, userId };
    const registration = await TournamentIndividualRegistration.findOne({
      where,
      transaction,
    });
    if (registration && registration.status !== nextStatus) {
      await registration.update({ status: nextStatus }, { transaction });
    } else if (!registration && nextStatus === "registered") {
      await TournamentIndividualRegistration.create(where, { transaction });
    }

    const active = nextStatus === "registered";
    return {
      outcome: "updated",
      data: {
        count: entries.length + Number(active) - Number(isRegistered),
        isRegistered: active,
      },
    };
  });
}
