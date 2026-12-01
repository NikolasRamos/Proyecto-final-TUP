import { type FormEvent, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";

import { listRanking, type RankingEntry } from "../api/ranking.api";
import AccountPagination from "../components/AccountPagination";
import ResourceListSkeleton from "../components/ResourceListSkeleton";
import { useDebouncedListSearch } from "../hooks/useDebouncedListSearch";
import type { PaginatedResponse } from "../types/api";

type RankingState =
  | { key: string; data: PaginatedResponse<RankingEntry> }
  | { key: string; error: true };

export default function RankingPage() {
  const [params] = useSearchParams();
  const isTeams = params.get("category") === "teams";

  return (
    <main className="app-shell list-page">
      <header className="list-page-header">
        <div>
          <h1>Ranking</h1>
          <p>Jugadores y equipos con más títulos en TorneX.</p>
        </div>
      </header>

      <nav className="ranking-nav" aria-label="Tablas del ranking">
        <Link to="/ranking" aria-current={isTeams ? undefined : "page"}>
          Jugadores
        </Link>
        <Link
          to="/ranking?category=teams"
          aria-current={isTeams ? "page" : undefined}
        >
          Equipos
        </Link>
      </nav>
      <RankingTable key={isTeams ? "teams" : "players"} isTeams={isTeams} />
    </main>
  );
}

function RankingTable({ isTeams }: { isTeams: boolean }) {
  const [params, setParams] = useSearchParams();
  const category = isTeams
    ? "teams"
    : params.get("category") === "team-players"
      ? "team-players"
      : "players";
  const search = params.get("search")?.trim() ?? "";
  const requestedPage = Number(params.get("page"));
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;
  const { searchInput, setSearchInput } = useDebouncedListSearch(
    search,
    setParams,
  );
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<RankingState | null>(null);
  const key = JSON.stringify([category, search, page, attempt]);
  const current = result?.key === key ? result : null;

  useEffect(() => {
    const controller = new AbortController();
    void listRanking(category, search, page, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        const lastPage = Math.max(data.pagination.totalPages, 1);
        if (page > lastPage) {
          setParams(
            (previous) => {
              const next = new URLSearchParams(previous);
              next.set("page", String(lastPage));
              return next;
            },
            { replace: true },
          );
          return;
        }
        setResult({ key, data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ key, error: true });
      });
    return () => controller.abort();
  }, [category, key, page, search, setParams]);

  function applySearch(nextCategory: string) {
    const next = new URLSearchParams(params);
    if (nextCategory === "players") next.delete("category");
    else next.set("category", nextCategory);
    const value = searchInput.trim();
    if (value) next.set("search", value);
    else next.delete("search");
    next.delete("page");
    setParams(next);
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    applySearch(category);
  }

  function setPage(nextPage: number) {
    const next = new URLSearchParams(params);
    next.set("page", String(nextPage));
    setParams(next);
  }

  return (
    <section
      className="list-panel"
      aria-label={isTeams ? "Ranking de equipos" : "Ranking de jugadores"}
    >
      <form
        className="list-toolbar ranking-toolbar"
        role="search"
        onSubmit={submitSearch}
      >
        <div className="filter-field filter-search">
          <label htmlFor="ranking-search">
            {isTeams ? "Buscar equipos" : "Buscar jugadores"}
          </label>
          <div className="search-control">
            <input
              id="ranking-search"
              type="search"
              maxLength={120}
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />
            <button className="filter-button" type="submit">
              Buscar
            </button>
          </div>
        </div>
        {!isTeams && (
          <div className="filter-field">
            <label htmlFor="ranking-category">Tipo de título</label>
            <select
              id="ranking-category"
              value={category}
              onChange={(event) => applySearch(event.target.value)}
            >
              <option value="players">Títulos individuales</option>
              <option value="team-players">Títulos con equipos</option>
            </select>
          </div>
        )}
      </form>

      {!current && <ResourceListSkeleton label="Cargando ranking…" items={3} />}

      {current && "error" in current && (
        <div role="alert" className="feedback-message feedback-error">
          <p>No se pudo cargar el ranking.</p>
          <button
            className="filter-button"
            type="button"
            onClick={() => setAttempt(attempt + 1)}
          >
            Reintentar
          </button>
        </div>
      )}

      {current && "data" in current && (
        <>
          {current.data.data.length === 0 ? (
            <p role="status">
              {search
                ? "No hay resultados para esa búsqueda."
                : "Todavía no hay títulos registrados en este ranking."}
            </p>
          ) : (
            <div className="ranking-table-wrap">
              <table
                className="ranking-table"
                aria-label={
                  isTeams
                    ? "Títulos de equipos"
                    : category === "team-players"
                      ? "Títulos con equipos"
                      : "Títulos individuales"
                }
              >
                <thead>
                  <tr>
                    <th scope="col">Puesto</th>
                    <th scope="col">{isTeams ? "Equipo" : "Jugador"}</th>
                    <th scope="col">Títulos</th>
                  </tr>
                </thead>
                <tbody>
                  {current.data.data.map(({ id, name, rank, titles }) => (
                    <tr key={id}>
                      <td>{rank}.</td>
                      <th scope="row">
                        {isTeams ? (
                          <Link to={`/teams/${id}`}>{name}</Link>
                        ) : (
                          name
                        )}
                      </th>
                      <td>{titles}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <AccountPagination
            page={page}
            totalPages={current.data.pagination.totalPages}
            onPage={setPage}
          />
        </>
      )}
    </section>
  );
}
