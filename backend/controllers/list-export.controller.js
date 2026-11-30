import { z } from "zod";

import { createListCsv, createListPdf } from "../reports/list-report.js";

export function listExportQuery(listQuery) {
  return listQuery.omit({ page: true, limit: true }).extend({
    format: z.enum(["pdf", "csv"], { error: "El formato debe ser pdf o csv" }),
  });
}

export async function exportList(
  request,
  response,
  { schema, name, title, columns, loadRows },
) {
  const result = schema.safeParse(request.query);
  if (!result.success) {
    return response.status(400).json({
      message: "Los parámetros de exportación no son válidos",
      errors: result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  const { format, ...filters } = result.data;
  try {
    const rows = await loadRows(filters);
    const report = { title, columns, rows };
    const isPdf = format === "pdf";
    const contents = isPdf
      ? await createListPdf(report)
      : createListCsv(report);
    response.set("Cache-Control", "private, no-store");
    response.attachment(`${name}.${format}`);
    response.set(
      "Content-Type",
      isPdf ? "application/pdf" : "text/csv; charset=utf-8",
    );
    return response.send(contents);
  } catch {
    return response
      .status(500)
      .json({ message: "No se pudo exportar el listado" });
  }
}
