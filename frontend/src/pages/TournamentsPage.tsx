import { type FormEvent, useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";

import { ApiError } from "../api/client";
import {
  createOrganizerRequest,
  getMyOrganizerRequest,
  type OrganizerRequestState,
} from "../api/organizer-requests.api";
import { exportTournaments, listTournaments } from "../api/tournaments.api";
import {
  getCompetitionManagerToken,
  useAuthSession,
} from "../auth/auth-session";
import ListExportActions from "../components/ListExportActions";
import ResourceListSkeleton from "../components/ResourceListSkeleton";
import TournamentCard from "../components/TournamentCard";
import { useDebouncedListSearch } from "../hooks/useDebouncedListSearch";
import type { Pagination } from "../types/api";
import {
  TOURNAMENT_MODALITIES,
  TOURNAMENT_MODALITY_LABELS,
  type Tournament,
  type TournamentModality,
  type TournamentStatus,
} from "../types/tournament";

const tournamentStatuses: TournamentStatus[] = [
  "draft",
  "open",
  "preparing",
  "in_progress",
  "finished",
  "cancelled",
];
const publicTournamentStatuses: TournamentStatus[] = [
  "open",
  "preparing",
  "in_progress",
];

const statusLabels: Record<TournamentStatus, string> = {
  draft: "Borrador",
  open: "Inscripción abierta",
  preparing: "En preparación",
  in_progress: "En curso",
  finished: "Finalizado",
  cancelled: "Cancelado",
};

type SortOption =
  | "createdAt-desc"
  | "createdAt-asc"
  | "name-asc"
  | "name-desc"
  | "startDate-asc"
  | "startDate-desc";

type ListState =
  | { status: "loading"; requestKey: string }
  | {
      status: "success";
      requestKey: string;
      tournaments: Tournament[];
      pagination: Pagination;
    }
  | { status: "error"; requestKey: string; message: string };

function getErrorMessage(error: unknown) {
  if (error instanceof TypeError) {
    return "No pudimos conectarnos con el servidor.";
  }

  return error instanceof Error
    ? error.message
    : "No pudimos cargar los torneos.";
}

function formatTournamentCount(total: number) {
  return `${total} ${total === 1 ? "torneo encontrado" : "torneos encontrados"}`;
}

function readPositiveInteger(value: string | null, fallback: number) {
  const parsedValue = Number(value);

  return Number.isInteger(parsedValue) && parsedValue > 0
    ? parsedValue
    : fallback;
}

function isTournamentModality(
  value: string | null,
): value is TournamentModality {
  return TOURNAMENT_MODALITIES.includes(value as TournamentModality);
}

function isSortOption(value: string | null): value is SortOption {
  return [
    "createdAt-desc",
    "createdAt-asc",
    "name-asc",
    "name-desc",
    "startDate-asc",
    "startDate-desc",
  ].includes(value ?? "");
}

export default function TournamentsPage({
  mine = false,
  archived = false,
}: {
  mine?: boolean;
  archived?: boolean;
}) {
  const { session } = useAuthSession();
  const isAdministrator =
    session.status === "signedIn" && session.user.role === "administrador";
  const isParticipant =
    session.status === "signedIn" && session.user.role === "participante";
  const sessionToken =
    session.status === "signedIn" ? session.token : undefined;
  const token = getCompetitionManagerToken(session);
  const visibleStatuses = token ? tournamentStatuses : publicTournamentStatuses;
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigationFeedback = (location.state as { feedback?: string } | null)
    ?.feedback;
  const search = searchParams.get("search")?.trim() ?? "";
  const statusParam = searchParams.get("status");
  const modalityParam = searchParams.get("modality");
  const sortParam = searchParams.get("sort");
  const status = visibleStatuses.find(
    (visibleStatus) => visibleStatus === statusParam,
  );
  const modality = isTournamentModality(modalityParam)
    ? modalityParam
    : undefined;
  const sort: SortOption = isSortOption(sortParam)
    ? sortParam
    : "createdAt-desc";
  const requestedLimit = readPositiveInteger(searchParams.get("limit"), 10);
  const page = readPositiveInteger(searchParams.get("page"), 1);
  const limit = [5, 10, 20].includes(requestedLimit) ? requestedLimit : 10;
  const [sortBy, order] = sort.split("-") as [
    "createdAt" | "name" | "startDate",
    "asc" | "desc",
  ];
  const requestKey = [
    mine,
    archived,
    search,
    status ?? "",
    modality ?? "",
    page,
    limit,
    sortBy,
    order,
  ].join("|");

  const { searchInput, setSearchInput } = useDebouncedListSearch(
    search,
    setSearchParams,
  );
  const [result, setResult] = useState<ListState>({
    status: "loading",
    requestKey,
  });
  const state: ListState =
    result.requestKey === requestKey
      ? result
      : { status: "loading", requestKey };

  useEffect(() => {
    let active = true;

    void listTournaments(
      {
        ...(mine ? { mine: true } : {}),
        ...(archived ? { archived: true } : {}),
        search: search || undefined,
        status,
        modality,
        page,
        limit,
        sortBy,
        order,
      },
      token,
    )
      .then((response) => {
        if (!active) {
          return;
        }

        const lastAvailablePage = Math.max(1, response.pagination.totalPages);

        if (page > lastAvailablePage) {
          setSearchParams(
            (currentParams) => {
              const nextParams = new URLSearchParams(currentParams);
              nextParams.set("page", String(lastAvailablePage));
              return nextParams;
            },
            { replace: true },
          );
          return;
        }

        setResult({
          status: "success",
          requestKey,
          tournaments: response.data,
          pagination: response.pagination,
        });
      })
      .catch((error: unknown) => {
        if (!active) {
          return;
        }

        setResult({
          status: "error",
          requestKey,
          message: getErrorMessage(error),
        });
      });

    return () => {
      active = false;
    };
  }, [
    search,
    status,
    modality,
    mine,
    archived,
    page,
    limit,
    sortBy,
    order,
    requestKey,
    setSearchParams,
    token,
  ]);

  function updateQuery(changes: Record<string, string | number | undefined>) {
    const nextParams = new URLSearchParams(searchParams);

    Object.entries(changes).forEach(([key, value]) => {
      if (value === undefined || value === "") {
        nextParams.delete(key);
      } else {
        nextParams.set(key, String(value));
      }
    });

    setSearchParams(nextParams);
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    updateQuery({ search: searchInput.trim() || undefined, page: 1 });
  }

  function clearFilters() {
    setSearchInput("");
    setSearchParams({});
  }

  const total = state.status === "success" ? state.pagination.total : 0;
  const totalPages =
    state.status === "success" ? state.pagination.totalPages : 0;
  const hasActiveFilters = Boolean(search || status || modality);

  const [showOrganizerForm, setShowOrganizerForm] = useState(false);
  const [organizerMessage, setOrganizerMessage] = useState("");
  const [requestState, setRequestState] =
    useState<OrganizerRequestState>("none");
  const [requestLoaded, setRequestLoaded] = useState(false);
  const [requestFeedback, setRequestFeedback] = useState("");
  const [requestError, setRequestError] = useState("");
  const [submittingRequest, setSubmittingRequest] = useState(false);

  useEffect(() => {
    if (!isParticipant || !sessionToken) return;
    const controller = new AbortController();
    void getMyOrganizerRequest(sessionToken, controller.signal).then(
      (answer) => {
        if (!controller.signal.aborted) {
          setRequestState(answer.state);
          setRequestLoaded(true);
        }
      },
      () => {
        if (!controller.signal.aborted) setRequestLoaded(true);
      },
    );
    return () => controller.abort();
  }, [isParticipant, sessionToken]);

  async function submitOrganizerRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sessionToken || submittingRequest || requestState === "pending")
      return;
    setSubmittingRequest(true);
    setRequestError("");
    setRequestFeedback("");
    try {
      const current = await getMyOrganizerRequest(sessionToken);
      if (current.state === "pending") {
        setRequestState("pending");
        setShowOrganizerForm(false);
        setOrganizerMessage("");
        setRequestFeedback(
          "Ya tenés una solicitud pendiente. Esperá la respuesta de un administrador.",
        );
        return;
      }
      await createOrganizerRequest(organizerMessage.trim(), sessionToken);
      setRequestState("pending");
      setShowOrganizerForm(false);
      setOrganizerMessage("");
      setRequestFeedback(
        "Solicitud enviada. Esperá la respuesta de un administrador.",
      );
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setRequestState("pending");
        setShowOrganizerForm(false);
        setOrganizerMessage("");
        setRequestFeedback(
          "Ya tenés una solicitud pendiente. Esperá la respuesta de un administrador.",
        );
      } else {
        setRequestError(
          error instanceof TypeError
            ? "No pudimos conectarnos con el servidor."
            : error instanceof ApiError
              ? error.message
              : "No se pudo enviar la solicitud.",
        );
      }
    } finally {
      setSubmittingRequest(false);
    }
  }

  return (
    <main className="app-shell list-page">
      <header className="list-page-header">
        <div>
          <span className="eyebrow">Competencias</span>
          <h1>
            {archived ? "Torneos retirados" : mine ? "Mis torneos" : "Torneos"}
          </h1>
          <p>
            {archived
              ? "Abrí un torneo retirado para consultar el motivo o restaurarlo."
              : mine
                ? "Consultá los torneos que creaste con tu cuenta."
                : token
                  ? "Consultá los torneos registrados y su información principal."
                  : "Buscá torneos con inscripción abierta o en curso."}
          </p>
        </div>
        <div className="detail-actions">
          {isAdministrator && (
            <Link
              className="secondary-button"
              to={archived ? "/tournaments" : "/tournaments/archived"}
            >
              {archived ? "Torneos" : "Torneos retirados"}
            </Link>
          )}
          {token && !archived && (
            <Link className="primary-link" to="/tournaments/new">
              Crear torneo
            </Link>
          )}
        </div>
      </header>

      {isParticipant && !mine && !archived && (
        <section
          className="form-card"
          aria-labelledby="organizer-request-title"
        >
          <h2 id="organizer-request-title">¿Querés organizar torneos?</h2>
          <p className="field-hint">
            Mandanos una solicitud contándonos por qué querés ser organizador.
            Un administrador la va a revisar y, si la aprueba, tu cuenta pasa a
            tener el rol de organizador.
          </p>
          {requestFeedback && (
            <p className="feedback-message feedback-success" role="status">
              {requestFeedback}
            </p>
          )}
          {requestState === "pending" && (
            <p className="feedback-message" role="status">
              Ya tenés una solicitud pendiente de aprobación.
            </p>
          )}
          {requestState === "rejected" && (
            <p className="feedback-message" role="status">
              Tu última solicitud fue rechazada. Podés enviar una nueva.
            </p>
          )}
          {requestState === "accepted" && (
            <p className="feedback-message feedback-success" role="status">
              Tu solicitud fue aprobada. Ya podés organizar torneos.
            </p>
          )}
          {requestState === "pending" ? (
            <div className="detail-actions">
              <button
                className="secondary-button"
                type="button"
                disabled={!requestLoaded}
                onClick={() => {
                  setRequestLoaded(false);
                  if (!sessionToken) return;
                  void getMyOrganizerRequest(sessionToken).then(
                    (answer) => {
                      setRequestState(answer.state);
                      setRequestLoaded(true);
                    },
                    () => setRequestLoaded(true),
                  );
                }}
              >
                Actualizar estado
              </button>
            </div>
          ) : !showOrganizerForm ? (
            <div className="detail-actions">
              <button
                className="primary-button"
                type="button"
                disabled={!requestLoaded}
                onClick={() => setShowOrganizerForm(true)}
              >
                {requestLoaded
                  ? "Solicitar ser organizador"
                  : "Consultando solicitud…"}
              </button>
            </div>
          ) : (
            <form onSubmit={(event) => void submitOrganizerRequest(event)}>
              <div className="form-field">
                <label htmlFor="organizer-request-message">
                  ¿Por qué querés ser organizador?
                </label>
                <textarea
                  id="organizer-request-message"
                  value={organizerMessage}
                  onChange={(event) => setOrganizerMessage(event.target.value)}
                  minLength={10}
                  maxLength={1000}
                  required
                  rows={4}
                  placeholder="Contanos qué experiencia tenés y qué torneo te gustaría organizar"
                />
                <p className="field-hint">
                  Escribí entre 10 y 1000 caracteres. {organizerMessage.length}
                  /1000
                </p>
              </div>
              {requestError && (
                <p className="feedback-message feedback-error" role="alert">
                  {requestError}
                </p>
              )}
              <div className="form-actions">
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => {
                    setShowOrganizerForm(false);
                    setRequestError("");
                  }}
                >
                  Cancelar
                </button>
                <button
                  className="primary-button"
                  type="submit"
                  disabled={
                    submittingRequest || organizerMessage.trim().length < 10
                  }
                >
                  Enviar solicitud
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      <section className="list-panel" aria-labelledby="tournament-list-title">
        {navigationFeedback && (
          <div className="form-feedback feedback-success" role="status">
            <strong>{navigationFeedback}</strong>
          </div>
        )}

        <form className="list-toolbar" onSubmit={handleSearch} role="search">
          <div className="filter-field filter-search">
            <label htmlFor="tournament-search">Buscar torneos</label>
            <div className="search-control">
              <input
                id="tournament-search"
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Nombre o descripción"
                maxLength={120}
              />
              <button className="filter-button" type="submit">
                Buscar
              </button>
            </div>
          </div>

          <div className="filter-field">
            <label htmlFor="tournament-status">Estado</label>
            <select
              id="tournament-status"
              value={status ?? ""}
              onChange={(event) =>
                updateQuery({
                  status: event.target.value || undefined,
                  page: 1,
                })
              }
            >
              <option value="">Todos</option>
              {visibleStatuses.map((tournamentStatus) => (
                <option key={tournamentStatus} value={tournamentStatus}>
                  {statusLabels[tournamentStatus]}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="tournament-modality">Modalidad</label>
            <select
              id="tournament-modality"
              value={modality ?? ""}
              onChange={(event) =>
                updateQuery({
                  modality: event.target.value || undefined,
                  page: 1,
                })
              }
            >
              <option value="">Todas</option>
              {TOURNAMENT_MODALITIES.map((tournamentModality) => (
                <option key={tournamentModality} value={tournamentModality}>
                  {TOURNAMENT_MODALITY_LABELS[tournamentModality]}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="tournament-sort">Ordenar por</label>
            <select
              id="tournament-sort"
              value={sort}
              onChange={(event) =>
                updateQuery({ sort: event.target.value, page: 1 })
              }
            >
              <option value="createdAt-desc">Más recientes</option>
              <option value="createdAt-asc">Más antiguos</option>
              <option value="name-asc">Nombre A-Z</option>
              <option value="name-desc">Nombre Z-A</option>
              <option value="startDate-asc">Inicio más próximo</option>
              <option value="startDate-desc">Inicio más lejano</option>
            </select>
          </div>

          <div className="filter-field filter-limit">
            <label htmlFor="tournament-limit">Por página</label>
            <select
              id="tournament-limit"
              value={limit}
              onChange={(event) =>
                updateQuery({ limit: Number(event.target.value), page: 1 })
              }
            >
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={20}>20</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              className="clear-filters-button"
              type="button"
              onClick={clearFilters}
            >
              Limpiar filtros
            </button>
          )}
        </form>

        <div className="section-heading list-results-heading">
          <div>
            <p className="section-kicker">Listado</p>
            <h2 id="tournament-list-title">
              {archived
                ? "Historial de retiros"
                : token
                  ? "Torneos registrados"
                  : "Torneos vigentes"}
            </h2>
          </div>
          {state.status === "success" && (
            <strong className="result-count" aria-live="polite">
              {formatTournamentCount(total)}
            </strong>
          )}
        </div>

        <ListExportActions
          download={(format) =>
            exportTournaments(
              { mine, archived, search, status, modality, sortBy, order },
              format,
              token,
            )
          }
          name={
            archived ? "torneos-retirados" : mine ? "mis-torneos" : "torneos"
          }
          disabled={state.status !== "success" || searchInput.trim() !== search}
        />

        {state.status === "loading" && (
          <ResourceListSkeleton
            label="Cargando listado de torneos…"
            items={4}
          />
        )}

        {state.status === "error" && (
          <p className="feedback-message feedback-error" role="alert">
            No se pudo cargar el listado. {state.message}
          </p>
        )}

        {state.status === "success" && state.tournaments.length === 0 && (
          <div className="feedback-message">
            <p>
              {hasActiveFilters
                ? "No encontramos torneos con los filtros seleccionados."
                : archived
                  ? "Todavía no hay torneos retirados."
                  : token
                    ? "Todavía no hay torneos registrados."
                    : "Todavía no hay torneos vigentes."}
            </p>
            {hasActiveFilters && (
              <button
                className="inline-action"
                type="button"
                onClick={clearFilters}
              >
                Ver todos los torneos
              </button>
            )}
          </div>
        )}

        {state.status === "success" && state.tournaments.length > 0 && (
          <div className="tournament-list-grid">
            {state.tournaments.map((tournament) => (
              <TournamentCard key={tournament.id} tournament={tournament} />
            ))}
          </div>
        )}

        {state.status === "success" && totalPages > 1 && (
          <nav className="pagination" aria-label="Paginación de torneos">
            <button
              type="button"
              onClick={() => updateQuery({ page: page - 1 })}
              disabled={page <= 1}
            >
              ← Anterior
            </button>
            <span aria-live="polite">
              Página <strong>{page}</strong> de <strong>{totalPages}</strong>
            </span>
            <button
              type="button"
              onClick={() => updateQuery({ page: page + 1 })}
              disabled={page >= totalPages}
            >
              Siguiente →
            </button>
          </nav>
        )}
      </section>
    </main>
  );
}
