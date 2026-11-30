import { useEffect, useState } from "react";
import { useLocation, type useSearchParams } from "react-router";

const SEARCH_DELAY_MS = 300;

export function useDebouncedListSearch(
  search: string,
  setSearchParams: ReturnType<typeof useSearchParams>[1],
) {
  const { pathname } = useLocation();
  const [draft, setDraft] = useState({ pathname, search, value: search });
  const changed = draft.pathname !== pathname || draft.search !== search;
  if (changed) setDraft({ pathname, search, value: search });

  const searchInput = changed ? search : draft.value;
  const pendingSearch = searchInput.trim();
  useEffect(() => {
    if (pendingSearch === search) return;
    const timer = window.setTimeout(() => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (pendingSearch) next.set("search", pendingSearch);
          else next.delete("search");
          next.set("page", "1");
          return next;
        },
        { replace: true },
      );
    }, SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [pendingSearch, search, setSearchParams]);

  return {
    searchInput,
    setSearchInput: (value: string) => setDraft({ pathname, search, value }),
  };
}
