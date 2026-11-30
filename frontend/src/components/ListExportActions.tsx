import { useState } from "react";

import { ApiError, type ListExportFormat } from "../api/client";

const exportFormats: ListExportFormat[] = ["pdf", "csv"];

export default function ListExportActions({
  download,
  name,
  disabled,
}: {
  download: (format: ListExportFormat) => Promise<Blob>;
  name: string;
  disabled: boolean;
}) {
  const [exporting, setExporting] = useState<ListExportFormat | null>(null);
  const [error, setError] = useState("");

  async function handleExport(format: ListExportFormat) {
    setError("");
    setExporting(format);
    try {
      const blob = await download(format);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${name}.${format}`;
      document.body.append(link);
      try {
        link.click();
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : "No se pudo descargar el listado. Volvé a intentar.",
      );
    } finally {
      setExporting(null);
    }
  }

  return (
    <div className="list-exports" aria-busy={exporting !== null}>
      <div className="detail-actions">
        {exportFormats.map((format) => (
          <button
            key={format}
            className="secondary-button"
            type="button"
            disabled={disabled || exporting !== null}
            onClick={() => void handleExport(format)}
          >
            {exporting === format
              ? `Preparando ${format.toUpperCase()}…`
              : `Exportar ${format.toUpperCase()}`}
          </button>
        ))}
      </div>
      {error && (
        <p className="feedback-message feedback-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
