import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../api";
import { useCatalogue } from "../catalogue";
import { useDialogFocus } from "../dialog";
import { genreLine, year } from "../format";
import { SearchIcon, XIcon, ChevronRightIcon } from "../icons";
import { navigate } from "../router";
import type { SearchResult } from "../types";
import { Poster } from "./Poster";

interface Props {
  open: boolean;
  onClose: () => void;
}

export function SearchPalette({ open, onClose }: Props) {
  const { catalogue } = useCatalogue();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useDialogFocus(open, dialogRef, inputRef, onClose);

  const suggestions = useMemo(() => {
    return [...(catalogue?.films ?? [])]
      .filter((film) => film.voteCount > 300)
      .sort((a, b) => b.popularity - a.popularity)
      .slice(0, 6);
  }, [catalogue]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setResults([]);
    setError(null);
    setActive(0);
  }, [open]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!open || trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    // Never keep the previous query's results selectable while the new one loads.
    setResults([]);
    setError(null);
    setActive(0);
    const timer = window.setTimeout(() => {
      api
        .search(trimmed, controller.signal)
        .then((response) => {
          setResults(response.results);
          setActive(0);
          setError(null);
        })
        .catch((reason: unknown) => {
          if (controller.signal.aborted) return;
          setError(reason instanceof Error ? reason.message : "Search is unavailable.");
          setResults([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 240);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  useEffect(() => {
    if (!listRef.current) return;
    const node = listRef.current.querySelector<HTMLElement>(`[data-index="${active}"]`);
    node?.scrollIntoView({ block: "nearest", behavior: "auto" });
  }, [active]);

  if (!open) return null;

  const visible = query.trim().length >= 2 ? results : suggestions.map(toSuggestion);
  const showSuggestions = query.trim().length < 2;

  function choose(result: SearchResult) {
    onClose();
    navigate(`/film/${result.id}`);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((value) => Math.min(visible.length - 1, value + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((value) => Math.max(0, value - 1));
    } else if (event.key === "Enter") {
      const item = visible[active];
      if (item) {
        event.preventDefault();
        choose(item);
      }
    }
  }

  return createPortal(
    <div className="palette-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div
        ref={dialogRef}
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label="Search films"
        tabIndex={-1}
      >
        <div className="palette__search">
          <SearchIcon size={20} />
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded={visible.length > 0}
            aria-autocomplete="list"
            aria-controls="search-results"
            aria-activedescendant={visible[active] ? `search-result-${active}` : undefined}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search for a film…"
            aria-label="Search for a film"
            autoComplete="off"
            spellCheck={false}
          />
          {loading ? <span className="spinner" aria-label="Searching" /> : null}
          {query ? (
            <button type="button" className="palette__clear" onClick={() => setQuery("")}>
              Clear
            </button>
          ) : null}
          <button
            type="button"
            className="icon-button icon-button--quiet"
            onClick={onClose}
            aria-label="Close search"
          >
            <XIcon size={18} />
          </button>
        </div>

        <div className="palette__label">
          {showSuggestions ? "Popular right now" : loading && !results.length ? "Searching" : "Films"}
          {!showSuggestions && !loading ? <span>{results.length} results</span> : null}
        </div>

        <div className="palette__results" id="search-results" role="listbox" aria-label="Films" ref={listRef}>
          {error ? <p className="palette__empty">{error}</p> : null}
          {!error && !loading && !visible.length ? (
            <p className="palette__empty">No films found for “{query.trim()}”.</p>
          ) : null}
          {visible.map((result, index) => {
            return (
              <button
                type="button"
                id={`search-result-${index}`}
                data-index={index}
                key={result.id}
                role="option"
                aria-selected={index === active}
                tabIndex={-1}
                className={`palette__result ${index === active ? "is-active" : ""}`}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(result)}
              >
                <span className="palette__poster">
                  <Poster film={{ id: result.id, title: result.title, posterPath: result.posterPath }} size="w185" />
                </span>
                <span className="palette__copy">
                  <span className="palette__title">
                    {result.title}
                    <span>{year({ year: result.year, releaseDate: "" })}</span>
                  </span>
                  <span className="palette__meta">
                    {result.genres.length ? `${genreLine({ genres: result.genres })} · ` : ""}
                    {result.voteCount ? `★ ${result.voteAverage.toFixed(1)}` : "New"}
                  </span>
                  {result.overview ? <span className="palette__overview">{result.overview}</span> : null}
                </span>
                <ChevronRightIcon size={16} className="palette__chevron" />
              </button>
            );
          })}
        </div>

        <div className="palette__foot">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> to move
          </span>
          <span>
            <kbd>↵</kbd> to open
          </span>
          <span className="palette__source">Search powered by TMDB</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function toSuggestion(film: {
  id: number;
  title: string;
  year: number | null;
  posterPath: string | null;
  overview: string;
  voteAverage: number;
  voteCount: number;
  genres: string[];
}): SearchResult {
  return { ...film, inCatalogue: true };
}
