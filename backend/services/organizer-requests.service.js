import { QueryTypes } from "sequelize";

import database from "../config/database.js";
import OrganizerRequest from "../models/OrganizerRequest.js";
import Role from "../models/role.js";
import User from "../models/user.js";

const ORGANIZER_ROLE = "organizador";

export function getMyOrganizerRequest(userId) {
  return OrganizerRequest.findOne({
    where: { userId },
    order: [
      ["createdAt", "DESC"],
      ["id", "DESC"],
    ],
  }).then((request) => ({ state: request?.status ?? "none" }));
}

export function createOrganizerRequest(userId, message) {
  return database.transaction(async (transaction) => {
    const user = await User.findByPk(userId, {
      attributes: ["idUsuario", "idRol"],
      transaction,
      lock: transaction.LOCK.SHARE,
    });
    if (!user) return { outcome: "account_not_found" };

    const currentRole = await Role.findByPk(user.idRol, { transaction });
    if (!currentRole) return { outcome: "role_not_found" };
    if (currentRole.nombre === ORGANIZER_ROLE) {
      return { outcome: "already_organizer" };
    }
    if (currentRole.nombre !== "participante") {
      return { outcome: "forbidden" };
    }

    const pending = await OrganizerRequest.findOne({
      where: { userId, status: "pending" },
      transaction,
    });
    if (pending) return { outcome: "already_pending" };

    const request = await OrganizerRequest.create(
      { userId, message },
      { transaction },
    );
    return { outcome: "created", request };
  });
}

export async function listOrganizerRequests({ status, page, limit }) {
  const where = status ? "WHERE r.status = $status" : "";
  const bind = status ? { status } : {};
  const select = `
    SELECT r.id, r.user_id AS "userId", u.nombre AS "userName",
      u.email AS "userEmail", r.message, r.status,
      r.created_at AS "createdAt", r.reviewed_at AS "reviewedAt",
      reviewer.nombre AS "reviewedByName"
    FROM organizer_requests r
    JOIN usuario u ON u."idUsuario" = r.user_id AND u."deletedAt" IS NULL
    LEFT JOIN usuario reviewer ON reviewer."idUsuario" = r.reviewed_by
    ${where}
  `;

  const [data, counts] = await Promise.all([
    database.query(
      `${select} ORDER BY r.created_at DESC, r.id DESC LIMIT $limit OFFSET $offset`,
      {
        bind: { ...bind, limit, offset: (page - 1) * limit },
        type: QueryTypes.SELECT,
      },
    ),
    database.query(`SELECT COUNT(*)::int AS total FROM (${select}) AS listed`, {
      bind,
      type: QueryTypes.SELECT,
    }),
  ]);

  const { total } = counts[0];
  return {
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export function decideOrganizerRequest(requestId, actorId, status) {
  return database.transaction(async (transaction) => {
    const request = await OrganizerRequest.findByPk(requestId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!request) return { outcome: "request_not_found" };
    if (request.status !== "pending") return { outcome: "already_decided" };

    if (status === "accepted") {
      const user = await User.findByPk(request.userId, {
        attributes: ["idUsuario", "idRol"],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!user) return { outcome: "account_not_found" };

      const organizerRole = await Role.findOne({
        where: { nombre: ORGANIZER_ROLE },
        transaction,
      });
      if (!organizerRole) return { outcome: "role_not_found" };

      await User.update(
        { idRol: organizerRole.idRol },
        { where: { idUsuario: request.userId }, transaction },
      );
    }

    const decided = await request.update(
      { status, reviewedBy: actorId, reviewedAt: new Date() },
      { transaction },
    );
    return { outcome: "decided", request: decided };
  });
}
