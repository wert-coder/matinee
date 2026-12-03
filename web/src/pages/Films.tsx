import { useEffect, useState } from "react";
import { api } from "../api";
import { compactNumber, fullNumber } from "../format";
import { useDebouncedValue, useMeta } from "../hooks";
import { SearchIcon } from "../icons";
import type { Movie } from "../types";
import { MovieCard } from "../components/MovieCard";
import { GridSkeleton } from "../components/Skeleton";

interface Filters {
  q: string;
  genre: string;
  decade: string;
  sort: string;
  offset: number;
}

const DECADES = ["2020", "2010", "2000", "1990", "1980", "1970", "1960", "1950", "1940", "1930"];
const PAGE_SIZE = 60;

export function Films() {
  const meta = useMeta();
  const [filters, setFilters] = useState<Filters>({
    q: "",
    genre: "",
    decade: "",
    sort: "popular",
    offset: 0,
  });
  const debounced = useDebouncedValue(filters.q.trim(), 220);
  const [items, setItems] = useState<Movie[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const reset = filters.offset === 0;
    setLoading(true);
    setError(null);
    if (reset) setItems([]);

    api
      .movies(
        {
          q: debounced || undefined,
          genre: filters.genre || undefined,
          decade: filters.decade || undefined,
          sort: filters.sort,
          offset: filters.offset,
          limit: PAGE_SIZE,
        },
        controller.signal,
      )
      .then((response) => {
        if (controller.signal.aborted) return;
        setItems((previous) => (reset ? response.items : [...previous, ...response.items]));
        setTotal(response.total);
        setHasMore(response.hasMore);
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : "Could not load the catalogue.");
        setLoading(false);
      });

    return () => controller.abort();
  }, [debounced, filters.genre, filters.decade, filters.sort, filters.offset, attempt]);

  const update = (patch: Partial<Filters>) =>
    setFilters((previous) => ({ ...previous, ...patch, offset: 0 }));

  const activeFilter = Boolean(debounced || filters.genre || filters.decade);
  const resultLabel = debounced
    ? `${fullNumber(total)} for “${debounced}”`
    : `${fullNumber(total)} films`;

  return (
    <div className="browse">
      <header className="page-head">
        <div>
          <p className="eyebrow">The catalogue</p>
          <h1 className="display page-title">The whole shelf.</h1>
          <p className="lede">
            {meta
              ? `${fullNumber(meta.films)} films from the MovieLens 25M index, each with at least 100 ratings.`
              : "Every film in the MovieLens 25M index with at least 100 ratings."}{" "}
            Rate anything you have seen — the desk takes it from there.
          </p>
        </div>
        {meta ? (
          <div className="page-head__stat">
            <span className="page-head__stat-value">{compactNumber(meta.dataset.ratings)}</span>
            <span className="eyebrow">ratings behind the model</span>
          </div>
        ) : null}
      </header>

      <div className="browse-controls">
        <div className="search-field search-field--browse">
          <SearchIcon size={18} />
          <input
            value={filters.q}
            onChange={(event) => update({ q: event.target.value })}
            placeholder="Search titles, moods, tags…"
            aria-label="Search films"
            autoComplete="off"
            spellCheck={false}
          />
          {filters.q ? (
            <button type="button" className="search-field__clear" onClick={() => update({ q: "" })}>
              Clear
            </button>
          ) : null}
        </div>

        <label className="select-field">
          <span>Sort</span>
          <select
            value={filters.sort}
            onChange={(event) => update({ sort: event.target.value })}
          >
            <option value="popular">Most rated</option>
            <option value="rating">Highest rated</option>
            <option value="year">Newest first</option>
            <option value="title">A–Z</option>
          </select>
        </label>

        <label className="select-field">
          <span>Decade</span>
          <select
            value={filters.decade}
            onChange={(event) => update({ decade: event.target.value })}
          >
            <option value="">All decades</option>
            {DECADES.map((decade) => (
              <option key={decade} value={decade}>
                {decade}s
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="genre-strip" role="group" aria-label="Filter by genre">
        <button
          type="button"
          className={`chip ${filters.genre === "" ? "is-active" : ""}`}
          onClick={() => update({ genre: "" })}
        >
          All
        </button>
        {(meta?.genres ?? []).map((genre) => (
          <button
            type="button"
            key={genre}
            className={`chip ${filters.genre === genre ? "is-active" : ""}`}
            onClick={() => update({ genre: filters.genre === genre ? "" : genre })}
          >
            {genre}
          </button>
        ))}
      </div>

      <div className="results-line">
        <span className="eyebrow">{resultLabel}</span>
        <span className="eyebrow">
          {loading
            ? "Loading"
            : items.length < total
              ? `Showing ${fullNumber(items.length)}`
              : activeFilter
                ? "Filtered"
                : "Full index"}
        </span>
      </div>

      {error && items.length === 0 ? (
        <div className="state-block">
          <p className="eyebrow">Connection</p>
          <h2>The catalogue didn’t answer.</h2>
          <p>{error}</p>
          <button type="button" className="btn" onClick={() => setAttempt((value) => value + 1)}>
            Try again
          </button>
        </div>
      ) : loading && items.length === 0 ? (
        <GridSkeleton count={12} />
      ) : items.length === 0 ? (
        <div className="state-block">
          <p className="eyebrow">Nothing found</p>
          <h2>No film fits that combination.</h2>
          <p>Try another decade, a broader genre, or a shorter search.</p>
          <button
            type="button"
            className="btn"
            onClick={() => setFilters({ q: "", genre: "", decade: "", sort: "popular", offset: 0 })}
          >
            Clear the filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid">
            {items.map((movie) => (
              <MovieCard key={movie.id} movie={movie} />
            ))}
          </div>
          {error ? <p className="inline-error">{error}</p> : null}
          {hasMore ? (
            <div className="load-more">
              <button
                type="button"
                className="btn"
                disabled={loading}
                onClick={() =>
                  setFilters((previous) => ({
                    ...previous,
                    offset: previous.offset + PAGE_SIZE,
                  }))
                }
              >
                {loading ? "Loading…" : "Load 60 more films"}
              </button>
            </div>
          ) : (
            <p className="end-note">End of the shelf.</p>
          )}
        </>
      )}
    </div>
  );
}
