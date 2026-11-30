import {
  addTeamMemberSchema,
  assignTeamCaptainSchema,
  createOwnTeamSchema,
  createTeamSchema,
  listTeamsQuerySchema,
  teamIdSchema,
  teamMemberUserIdSchema,
  updateTeamSchema,
} from "../schemas/team.schema.js";
import {
  addTeamMember,
  assignTeamCaptain,
  createTeam,
  deleteTeam,
  getTeamById,
  listTeamMembers,
  listTeams,
  listTeamsForExport,
  removeTeamMember,
  updateTeam,
} from "../services/teams.service.js";
import { exportList, listExportQuery } from "./list-export.controller.js";

const teamExportSchema = listExportQuery(listTeamsQuerySchema);
const teamExportColumns = [
  ["ID", 48],
  ["Equipo", 200],
  ["Descripción", 340],
  ["Capitán", 155],
];

export function exportTeamsHandler(request, response) {
  return exportList(request, response, {
    schema: teamExportSchema,
    name: "equipos",
    title: "Listado de equipos",
    columns: teamExportColumns,
    async loadRows(filters) {
      const teams = await listTeamsForExport(filters);
      return teams.map((team) => [
        team.id,
        team.name,
        team.description,
        team.captainName ??
          (team.captainAccountId ? `Usuario #${team.captainAccountId}` : ""),
      ]);
    },
  });
}

export async function listTeamsHandler(request, response) {
  const validation = listTeamsQuerySchema.safeParse(request.query);

  if (!validation.success) {
    return response.status(400).json({
      message: "Los filtros del listado no son validos",
      errors: validation.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  try {
    const { page, limit } = validation.data;
    const { count, rows } = await listTeams(validation.data);

    return response.status(200).json({
      data: rows,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    });
  } catch {
    return response.status(500).json({
      message: "No se pudieron obtener los equipos",
    });
  }
}

export async function getTeamByIdHandler(request, response) {
  const validation = teamIdSchema.safeParse(request.params.id);

  if (!validation.success) {
    return response.status(400).json({
      message: "El identificador del equipo no es valido",
    });
  }

  try {
    const team = await getTeamById(validation.data);

    if (!team) {
      return response.status(404).json({
        message: "Equipo no encontrado",
      });
    }

    return response.status(200).json({
      data: team,
    });
  } catch {
    return response.status(500).json({
      message: "No se pudo obtener el equipo",
    });
  }
}

export async function createTeamHandler(request, response) {
  const createsOwnTeam = response.locals.authRole === "participante";
  const schema = createsOwnTeam ? createOwnTeamSchema : createTeamSchema;
  const validation = schema.safeParse(request.body);

  if (!validation.success) {
    return response.status(400).json({
      message: "Los datos del equipo no son validos",
      errors: validation.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  try {
    const teamData = createsOwnTeam
      ? { ...validation.data, captainId: response.locals.authUser.idUsuario }
      : validation.data;
    const team = await createTeam(teamData);
    if (!team) {
      return response
        .status(404)
        .json({ message: "No se encontró una cuenta activa para el capitán" });
    }

    return response.status(201).json({
      message: "Equipo creado correctamente",
      data: team,
    });
  } catch {
    return response.status(500).json({
      message: "No se pudo crear el equipo",
    });
  }
}

export async function assignTeamCaptainHandler(request, response) {
  const id = teamIdSchema.safeParse(request.params.id);
  const payload = assignTeamCaptainSchema.safeParse(request.body);
  if (!id.success || !payload.success) {
    return response
      .status(400)
      .json({ message: "Indicá un equipo y una cuenta válidos" });
  }

  try {
    const result = await assignTeamCaptain(id.data, payload.data.captainId);
    if (result.outcome === "team_not_found") {
      return response.status(404).json({ message: "Equipo no encontrado" });
    }
    if (result.outcome === "captain_not_found") {
      return response
        .status(404)
        .json({ message: "No se encontró una cuenta activa para el capitán" });
    }

    return response
      .status(200)
      .json({ message: "Capitán asignado correctamente", data: result.team });
  } catch {
    return response
      .status(500)
      .json({ message: "No se pudo asignar el capitán" });
  }
}

export async function updateTeamHandler(request, response) {
  const idValidation = teamIdSchema.safeParse(request.params.id);

  if (!idValidation.success) {
    return response.status(400).json({
      message: "El identificador del equipo no es valido",
    });
  }

  const dataValidation = updateTeamSchema.safeParse(request.body);

  if (!dataValidation.success) {
    return response.status(400).json({
      message: "Los datos del equipo no son validos",
      errors: dataValidation.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  try {
    const team = await updateTeam(idValidation.data, dataValidation.data);

    if (!team) {
      return response.status(404).json({
        message: "Equipo no encontrado",
      });
    }

    return response.status(200).json({
      message: "Equipo actualizado correctamente",
      data: team,
    });
  } catch {
    return response.status(500).json({
      message: "No se pudo actualizar el equipo",
    });
  }
}

export async function deleteTeamHandler(request, response) {
  const validation = teamIdSchema.safeParse(request.params.id);

  if (!validation.success) {
    return response.status(400).json({
      message: "El identificador del equipo no es valido",
    });
  }

  try {
    const result = await deleteTeam(validation.data, {
      userId: response.locals.authUser.idUsuario,
      role: response.locals.authRole,
    });

    if (result.outcome === "team_not_found") {
      return response.status(404).json({
        message: "Equipo no encontrado",
      });
    }

    if (result.outcome === "forbidden") {
      return response.status(403).json({
        message:
          "Solo el capitán del equipo o un administrador puede eliminarlo",
      });
    }

    if (result.outcome === "has_registrations") {
      return response.status(409).json({
        message: "No se puede eliminar un equipo con inscripciones registradas",
      });
    }

    return response.status(200).json({
      message: "Equipo eliminado correctamente",
    });
  } catch {
    return response.status(500).json({
      message: "No se pudo eliminar el equipo",
    });
  }
}

export async function addTeamMemberHandler(request, response) {
  const teamIdValidation = teamIdSchema.safeParse(request.params.teamId);

  if (!teamIdValidation.success) {
    return response.status(400).json({
      message: "El identificador del equipo no es valido",
    });
  }

  const dataValidation = addTeamMemberSchema.safeParse(request.body);

  if (!dataValidation.success) {
    return response.status(400).json({
      message: "Los datos del integrante no son validos",
      errors: dataValidation.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  try {
    const result = await addTeamMember(
      teamIdValidation.data,
      dataValidation.data.userId,
    );

    if (result.outcome === "team_not_found") {
      return response.status(404).json({
        message: "Equipo no encontrado",
      });
    }

    if (result.outcome === "already_member") {
      return response.status(409).json({
        message: "El usuario ya pertenece al equipo",
      });
    }

    return response.status(201).json({
      message: "Integrante agregado correctamente",
      data: result.membership,
    });
  } catch {
    return response.status(500).json({
      message: "No se pudo agregar el integrante",
    });
  }
}

export async function listTeamMembersHandler(request, response) {
  const validation = teamIdSchema.safeParse(request.params.teamId);

  if (!validation.success) {
    return response.status(400).json({
      message: "El identificador del equipo no es valido",
    });
  }

  try {
    const result = await listTeamMembers(validation.data);

    if (result.outcome === "team_not_found") {
      return response.status(404).json({
        message: "Equipo no encontrado",
      });
    }

    return response.status(200).json({
      data: result.members,
    });
  } catch {
    return response.status(500).json({
      message: "No se pudieron obtener los integrantes del equipo",
    });
  }
}

export async function removeTeamMemberHandler(request, response) {
  const teamIdValidation = teamIdSchema.safeParse(request.params.teamId);

  if (!teamIdValidation.success) {
    return response.status(400).json({
      message: "El identificador del equipo no es valido",
    });
  }

  const userIdValidation = teamMemberUserIdSchema.safeParse(
    request.params.userId,
  );

  if (!userIdValidation.success) {
    return response.status(400).json({
      message: "El identificador del integrante no es valido",
    });
  }

  try {
    const result = await removeTeamMember(
      teamIdValidation.data,
      userIdValidation.data,
    );

    if (result.outcome === "team_not_found") {
      return response.status(404).json({
        message: "Equipo no encontrado",
      });
    }

    if (result.outcome === "captain_cannot_be_removed") {
      return response.status(409).json({
        message: "El capitan no puede ser eliminado del equipo",
      });
    }

    if (result.outcome === "member_not_found") {
      return response.status(404).json({
        message: "El usuario no pertenece al equipo",
      });
    }

    return response.status(200).json({
      message: "Integrante eliminado correctamente",
    });
  } catch {
    return response.status(500).json({
      message: "No se pudo eliminar el integrante",
    });
  }
}
