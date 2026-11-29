import database from "../config/database.js";
import Tournament from "../models/Tournament.js";

export function withLockedTournament(id, operation) {
  return database.transaction(async (transaction) => {
    const tournament = await Tournament.findByPk(id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!tournament) return { outcome: "not_found" };
    return operation(tournament, transaction);
  });
}
