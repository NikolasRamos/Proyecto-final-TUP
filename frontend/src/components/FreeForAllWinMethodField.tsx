import { useId } from "react";

import {
  FREE_FOR_ALL_WIN_METHOD_LABELS,
  FREE_FOR_ALL_WIN_METHODS,
  type FreeForAllWinMethod,
} from "../../../shared/free-for-all.ts";

export default function FreeForAllWinMethodField({
  value,
  onChange,
  disabled,
}: {
  value: FreeForAllWinMethod | null;
  onChange: (value: FreeForAllWinMethod | null) => void;
  disabled: boolean;
}) {
  const id = useId();
  return (
    <div className="form-field">
      <label htmlFor={id}>Método de victoria</label>
      <select
        id={id}
        required
        disabled={disabled}
        value={value ?? ""}
        onChange={(event) =>
          onChange(
            FREE_FOR_ALL_WIN_METHODS.find(
              (method) => method === event.target.value,
            ) ?? null,
          )
        }
      >
        <option value="">Elegí un método</option>
        {FREE_FOR_ALL_WIN_METHODS.map((method) => (
          <option key={method} value={method}>
            {FREE_FOR_ALL_WIN_METHOD_LABELS[method]}
          </option>
        ))}
      </select>
    </div>
  );
}
