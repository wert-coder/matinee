import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { api } from "../api";
import { compactNumber, genreLine, yearLabel } from "../format";
import { useDebouncedValue } from "../hooks";
import { BookmarkIcon, CloseIcon, SearchIcon } from "../icons";
import { navigate } from "../router";
import { useMatinee } from "../store";
import type { Movie } from "../types";
import { Stars } from "./Stars";

interface SearchPaletteProps {
  open: boolean;
  onClose: () => void;
}

export function SearchPalette({ open, onClose }: SearchPaletteProps) {
  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query.trim(), 150);
  const [items, setItems] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const state = useMatinee();

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    document.body.classList.add("no-scroll");
    return () => {
      window.clearTimeout(timer);
      document.body.classList.remove("no-scroll");
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api
      .movies({ q: debounced || undefined, sort: "popular", limit: 8 }, controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        setItems(response.items);
        setActive(0);
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : "Search failed.");
        setLoading(false);
      });
    return () => controller.abort();
  }, [open, debounced]);

  useEffect(() => {
    if (!open) return;
    const element = document.getElementById(`search-result-${active}`);
    element?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  if (!open) return null;

  function choose(movie: Movie) {
    onClose();
    navigate(`/film/${movie.id}`);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((value) => Math.max(0, Math.min(items.length - 1, value + 1)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((value) => Math.max(0, value - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const movie = items[active];
      if (movie) choose(movie);
    } else if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  }

  return (
    <div
      className="palette"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="palette__panel" role="dialog" aria-modal="true" aria-label="Search films">
        <div className="palette__search">
          <SearchIcon size={20} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Film title, mood, year…"
            aria-label="Search films"
            autoComplete="off"
            spellCheck={false}
          />
          <button type="button" className="palette__close" onClick={onClose} aria-label="Close search">
            <CloseIcon />
          </button>
        </div>

        <div className="palette__label">
          <span>{debounced ? "Results" : "Popular now"}</span>
          <span aria-live="polite">
            {loading ? "Searching" : error ? "Unavailable" : `${items.length} films`}
          </span>
        </div>

        <div className="palette__results" role="listbox" aria-label="Films">
          {error ? <p className="palette__empty">{error}</p> : null}
          {!error && !loading && items.length === 0 ? (
            <p className="palette__empty">No films match “{debounced}”.</p>
          ) : null}
          {items.map((movie, index) => {
            const rating = state.ratings[movie.id] ?? 0;
            const saved = state.watchlist.includes(movie.id);
            return (
              <button
                type="button"
                key={movie.id}
                id={`search-result-${index}`}
                role="option"
                aria-selected={index === active}
                className={`search-hit ${index === active ? "is-active" : ""}`}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(movie)}
              >
                <span className={`search-hit__swatch search-hit__swatch--${movie.id % 8}`} aria-hidden="true">
                  {movie.title.slice(0, 1)}
                </span>
                <span className="search-hit__copy">
                  <span className="search-hit__title">{movie.title}</span>
                  <span className="search-hit__meta">
                    {yearLabel(movie.year)} · {genreLine(movie.genres)} · {compactNumber(movie.ratings)} ratings
                  </span>
                </span>
                <span className="search-hit__side">
                  {rating ? (
                    <Stars value={rating} readOnly size="sm" />
                  ) : saved ? (
                    <BookmarkIcon filled size={14} />
                  ) : (
                    <span className="search-hit__mean">{movie.mean.toFixed(1)}</span>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <div className="palette__footer">
          <span>↑↓ to move · ↵ to open · esc to close</span>
          <span>Matinee · a private film index</span>
        </div>
      </div>
    </div>
  );
}
