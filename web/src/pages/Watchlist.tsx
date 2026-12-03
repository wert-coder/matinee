import { useEffect, useState } from "react";
import { api } from "../api";
import { ShuffleIcon } from "../icons";
import { navigate, Link } from "../router";
import { useMatinee } from "../store";
import type { Movie } from "../types";
import { MovieCard } from "../components/MovieCard";
import { GridSkeleton } from "../components/Skeleton";

export function Watchlist() {
  const state = useMatinee();
  const idsKey = state.watchlist.join(",");
  const [items, setItems] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(state.watchlist.length > 0);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!state.watchlist.length) {
      setItems([]);
      setLoading(false);
      setError(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api
      .moviesByIds(state.watchlist, controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        setItems(response.items);
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : "Could not load your watchlist.");
        setLoading(false);
      });
    return () => controller.abort();
  }, [idsKey, attempt]);

  function pickRandom() {
    if (!state.watchlist.length) return;
    const id = state.watchlist[Math.floor(Math.random() * state.watchlist.length)];
    navigate(`/film/${id}`);
  }

  if (!state.watchlist.length) {
    return (
      <div className="state-block state-block--page">
        <p className="eyebrow">The shelf</p>
        <h1>Nothing saved yet.</h1>
        <p>
          Use the bookmark on any film card. Saved films are held back from your
          recommendations until you have rated them.
        </p>
        <Link to="/films" className="btn">
          Browse the catalogue
        </Link>
      </div>
    );
  }

  return (
    <div className="watchlist-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Saved for later</p>
          <h1 className="display page-title">The shelf.</h1>
          <p className="lede">
            {state.watchlist.length} {state.watchlist.length === 1 ? "film" : "films"} waiting.
            These are left out of Discover until you rate them.
          </p>
        </div>
        <button type="button" className="btn" onClick={pickRandom} disabled={state.watchlist.length < 2}>
          <ShuffleIcon size={15} /> Pick one at random
        </button>
      </header>

      {error ? (
        <div className="state-block">
          <p className="eyebrow">Connection</p>
          <h2>The shelf didn’t load.</h2>
          <p>{error}</p>
          <button type="button" className="btn" onClick={() => setAttempt((value) => value + 1)}>
            Try again
          </button>
        </div>
      ) : loading ? (
        <GridSkeleton count={state.watchlist.length} />
      ) : (
        <div className="grid">
          {items.map((movie) => (
            <MovieCard key={movie.id} movie={movie} />
          ))}
        </div>
      )}
    </div>
  );
}
