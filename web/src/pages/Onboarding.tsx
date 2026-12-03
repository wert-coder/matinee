import { useEffect, useState } from "react";
import { api } from "../api";
import { compactNumber } from "../format";
import { useDebouncedValue } from "../hooks";
import { ArrowRightIcon, SearchIcon } from "../icons";
import { Link } from "../router";
import { ratingCount, TASTE_THRESHOLD, useMatinee } from "../store";
import type { Movie } from "../types";
import { GridSkeleton } from "../components/Skeleton";
import { MovieCard } from "../components/MovieCard";

export function Onboarding() {
  const state = useMatinee();
  const count = ratingCount(state);
  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query.trim(), 220);
  const [items, setItems] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api
      .movies(
        { q: debounced || undefined, sort: "popular", limit: 30 },
        controller.signal,
      )
      .then((response) => {
        if (controller.signal.aborted) return;
        setItems(response.items);
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : "Could not load films.");
        setLoading(false);
      });
    return () => controller.abort();
  }, [debounced, attempt]);

  return (
    <div className="onboarding">
      <header className="onboarding__head">
        <div className="onboarding__intro">
          <p className="eyebrow">Matinee · a private film desk</p>
          <h1 className="display display--hero">
            Five films.
            <br />
            <em>That’s the whole sign-up.</em>
          </h1>
          <p className="lede">
            Rate things you’ve loved — or loved to argue about. The desk folds
            those ratings into a taste profile, then ranks the catalogue against
            it. No account, no email, no streaming-service nagging.
          </p>
        </div>

        <aside className="progress-card" aria-label="Taste profile progress">
          <div className="progress-card__top">
            <span className="eyebrow">Taste profile</span>
            <span className="progress-card__count">
              {count}
              <span> / {TASTE_THRESHOLD}</span>
            </span>
          </div>
          <div className="progress-ticks" aria-hidden="true">
            {Array.from({ length: TASTE_THRESHOLD }, (_, index) => (
              <span
                key={index}
                className={`progress-tick ${count > index ? "is-filled" : ""}`}
              >
                {String(index + 1).padStart(2, "0")}
              </span>
            ))}
          </div>
          <p className="progress-card__note">
            {count === 0
              ? "Start with five. You can change any rating later."
              : count < TASTE_THRESHOLD
                ? `${TASTE_THRESHOLD - count} more and the shortlist unlocks.`
                : "Profile ready. Opening the desk…"}
          </p>
          <Link to="/films" className="text-link">
            Browse the full catalogue <ArrowRightIcon size={14} />
          </Link>
        </aside>
      </header>

      <div className="search-field search-field--wide">
        <SearchIcon size={18} />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Find a film you’ve seen…"
          aria-label="Find a film you have seen"
          autoComplete="off"
          spellCheck={false}
        />
        {query ? (
          <button type="button" className="search-field__clear" onClick={() => setQuery("")}>
            Clear
          </button>
        ) : null}
      </div>

      <div className="section-head">
        <div>
          <p className="eyebrow">{debounced ? "Archive search" : "A place to start"}</p>
          <h2 className="section-title">{debounced ? "Results" : "Popular on the desk"}</h2>
        </div>
        <span className="section-head__side">
          {loading ? "Loading" : `${compactNumber(items.length)} films`}
        </span>
      </div>

      {error ? (
        <div className="state-block">
          <p className="eyebrow">Connection</p>
          <h3>The catalogue didn’t answer.</h3>
          <p>{error}</p>
          <button type="button" className="btn" onClick={() => setAttempt((value) => value + 1)}>
            Try again
          </button>
        </div>
      ) : loading ? (
        <GridSkeleton count={10} />
      ) : items.length === 0 ? (
        <div className="state-block">
          <p className="eyebrow">Nothing found</p>
          <h3>No film matches “{debounced}”.</h3>
          <p>Try a shorter title, or browse the full catalogue.</p>
          <Link to="/films" className="btn">
            Browse films
          </Link>
        </div>
      ) : (
        <div className="grid">
          {items.map((movie) => (
            <MovieCard key={movie.id} movie={movie} />
          ))}
        </div>
      )}

      <p className="fine-print">
        Ratings live in this browser. Nothing is tied to an account, an email,
        or a profile you have to maintain elsewhere.
      </p>
    </div>
  );
}
