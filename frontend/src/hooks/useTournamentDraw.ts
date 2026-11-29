import { useEffect, useState } from "react";

import { ApiError } from "../api/client";
import {
  getTournamentInitialDraw,
  type TournamentInitialDraw,
} from "../api/matches.api";

type DrawState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; draw: TournamentInitialDraw | null };

export function useTournamentDraw(id?: number, token?: string) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    id: number;
    token?: string;
    attempt: number;
    state: DrawState;
  }>();

  useEffect(() => {
    if (id === undefined) return;

    const controller = new AbortController();
    const receive = (state: DrawState) => {
      if (!controller.signal.aborted) {
        setResult({ id, token, attempt, state });
      }
    };

    void getTournamentInitialDraw(id, token, controller.signal)
      .then(({ data }) => receive({ status: "success", draw: data }))
      .catch((error: unknown) =>
        receive({
          status: "error",
          message:
            error instanceof ApiError
              ? error.message
              : "No se pudo cargar el sorteo.",
        }),
      );

    return () => controller.abort();
  }, [id, token, attempt]);

  const state: DrawState =
    result &&
    result.id === id &&
    result.token === token &&
    result.attempt === attempt
      ? result.state
      : { status: "loading" };

  return {
    state,
    reload: () => setAttempt((current) => current + 1),
    replaceDraw: (draw: TournamentInitialDraw) => {
      if (id !== undefined) {
        setResult({ id, token, attempt, state: { status: "success", draw } });
      }
    },
  };
}
