import { useEffect, useState } from "react";
import { api } from "../api";
import { compactNumber, fullNumber, yearLabel } from "../format";
import { ArrowLeftIcon, ArrowRightIcon, BookmarkIcon } from "../icons";
import { Link } from "../router";
import { ratingEntries, setRating, toggleWatchlist, useMatinee } from "../store";
import type { FilmResponse } from "../types";
import { MovieCard } from "../components/MovieCard";
import { Poster } from "../components/Poster";
import { Stars } from "../components/Stars";

export function Film({ id }: { id: number }) {
  const state = useMatinee();
  const [film, setFilm] = useState<FilmResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [predicted, setPredicted] = useState<number | null>(null);
  const entries = ratingEntries(state);
  const entriesKey = JSON.stringify(entries);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setFilm(null);
    api
      .film(id, controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        setFilm(response);
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : "Could not load this film.");
        setLoading(false);
      });
    return () => controller.abort();
  }, [id, attempt]);

  useEffect(() => {
    if (entries.length < 3) {
      setPredicted(null);
      return;
    }
    const controller = new AbortController();
    api
      .predict(entries, [id], controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        setPredicted(response.predictions[0]?.predicted ?? null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setPredicted(null);
      });
    return () => controller.abort();
  }, [id, entriesKey]);

  useEffect(() => {
    if (film) document.title = `${film.movie.title} — Matinee`;
    return () => {
      document.title = "Matinee — a film desk";
    };
  }, [film]);

  if (loading) {
    return (
      <div className="film" aria-busy="true">
        <div className="film__top">
          <span className="skeleton-line skeleton-line--tiny" />
        </div>
        <div className="film-hero">
          <div className="poster skeleton-block" />
          <div>
            <span className="skeleton-line skeleton-line--eyebrow" />
            <span className="skeleton-line skeleton-line--display" />
            <span className="skeleton-line" style={{ width: "40%" }} />
            <span className="skeleton-line" style={{ width: "72%", marginTop: 28 }} />
          </div>
        </div>
      </div>
    );
  }

  if (error || !film) {
    return (
      <div className="state-block state-block--page">
        <p className="eyebrow">The archive</p>
        <h1>That film isn’t on the shelf.</h1>
        <p>{error ?? "The film could not be found."}</p>
        <div className="action-row">
          <button type="button" className="btn" onClick={() => setAttempt((value) => value + 1)}>
            Try again
          </button>
          <Link to="/films" className="btn btn--solid">
            Back to the catalogue
          </Link>
        </div>
      </div>
    );
  }

  const { movie, similar } = film;
  const rating = state.ratings[movie.id] ?? 0;
  const saved = state.watchlist.includes(movie.id);
  const predictedVisible = entries.length >= 3 && predicted !== null;

  return (
    <div className="film">
      <div className="film__top">
        <Link to="/films" className="text-link">
          <ArrowLeftIcon size={14} /> All films
        </Link>
        <span className="eyebrow">Film No. {String(movie.id).padStart(4, "0")}</span>
      </div>

      <article className="film-hero">
        <div className="film-hero__poster">
          <Poster movie={movie} />
          <dl className="film-stats">
            <div>
              <dt>Average</dt>
              <dd>{movie.mean.toFixed(1)}</dd>
            </div>
            <div>
              <dt>Ratings</dt>
              <dd>{compactNumber(movie.ratings)}</dd>
            </div>
            <div>
              <dt>Year</dt>
              <dd>{yearLabel(movie.year)}</dd>
            </div>
          </dl>
        </div>

        <div className="film-hero__copy">
          <h1 className="display film-title">{movie.title}</h1>
          <p className="hero__meta">
            {movie.year ?? "n.d."} <span>·</span> {movie.genres.join(", ")} <span>·</span>{" "}
            {fullNumber(movie.ratings)} ratings
          </p>
          {movie.tags.length ? (
            <div className="tag-row">
              {movie.tags.map((tag) => (
                <span className="tag" key={tag}>
                  {tag}
                </span>
              ))}
            </div>
          ) : null}

          <div className="film-actions">
            <div className="rate-panel">
              <span className="eyebrow">Your rating</span>
              <Stars
                value={rating}
                onChange={(value) => setRating(movie.id, value)}
                size="lg"
                label={`Your rating for ${movie.title}`}
              />
              <span className="rate-panel__note">
                {rating ? `You rated this ${rating} / 5` : "Not rated yet"}
              </span>
            </div>
            <button
              type="button"
              className={`btn ${saved ? "btn--selected" : ""}`}
              onClick={() => toggleWatchlist(movie.id)}
              aria-pressed={saved}
            >
              <BookmarkIcon filled={saved} size={14} />
              {saved ? "Saved for later" : "Save for later"}
            </button>
          </div>

          {predictedVisible ? (
            <div className="prediction-panel">
              <span className="eyebrow">For your taste</span>
              <strong>{predicted.toFixed(1)}</strong>
              <span className="prediction-panel__of">/ 5 predicted</span>
              <Link to="/method" className="text-link text-link--quiet">
                How this is calculated <ArrowRightIcon size={13} />
              </Link>
            </div>
          ) : entries.length < 3 ? (
            <p className="fine-print">
              Rate {3 - entries.length} more {3 - entries.length === 1 ? "film" : "films"} to see
              a prediction for this one.
            </p>
          ) : null}

          <p className="film-note">
            Prediction is a ridge-regression fold-in over the film’s latent
            factors, not a guess from plot keywords. Your ratings stay in this
            browser.
          </p>
        </div>
      </article>

      <section className="section">
        <header className="section-head">
          <div>
            <p className="eyebrow">Nearest neighbours</p>
            <h2 className="section-title">More like this</h2>
          </div>
          <span className="section-head__side">{similar.length} films</span>
        </header>
        <div className="grid">
          {similar.map((item) => (
            <MovieCard key={item.movie.id} movie={item.movie} />
          ))}
        </div>
      </section>
    </div>
  );
}
