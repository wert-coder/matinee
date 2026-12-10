import { useEffect, useState } from "react";
import { useCatalogue } from "../catalogue";
import { backdrop, genreLine, image, runtime, year } from "../format";
import { useExplain, useFilmData, useSimilar } from "../hooks";
import {
  ArrowLeftIcon,
  CheckIcon,
  ExternalIcon,
  HeartIcon,
  PlayIcon,
  ShuffleIcon,
  StarIcon,
  XIcon,
  BookmarkIcon,
} from "../icons";
import { Link, browseReturnHref, navigate } from "../router";
import { setRegion, toggleRating, toggleWatchlist, useTaste } from "../store";
import {
  eligibleSurprises,
  pickSurprise,
  readSurprisePool,
  rememberSurprisePool,
} from "../surprise";
import type { Film, Pick } from "../types";
import { FilmRow, type RowItem } from "../components/FilmRow";
import { Poster } from "../components/Poster";
import { ProviderBadges } from "../components/ProviderBadges";
import { TrailerModal } from "../components/TrailerModal";
import { EmptyState } from "../components/EmptyState";
import { Skeleton } from "../components/Skeleton";

export function Film({ id }: { id: number }) {
  const { catalogue, byId } = useCatalogue();
  const { film, providers, loading, error } = useFilmData(id);
  const { picks, error: similarError, reload: retrySimilar } = useSimilar(film);
  const {
    data: explanation,
    loading: explaining,
    error: explainError,
    reload: retryExplain,
  } = useExplain(film);
  const taste = useTaste();
  const [trailerOpen, setTrailerOpen] = useState(false);

  useEffect(() => {
    // A route change can leave this component mounted while the next film loads
    // or fails; never let the previous film's title stand in for the new page.
    document.title = film
      ? `${film.title} (${year(film)}) — Matinee`
      : error
        ? "Film not found — Matinee"
        : "Matinee — Find your next favorite film";
  }, [film, error]);

  if (loading && !film) {
    return <FilmSkeleton />;
  }

  if (!film) {
    return (
      <div className="container page">
        <EmptyState
          eyebrow="Not found"
          title="That film isn't on the shelf."
          body={error ?? "The film may have been removed, or the link is incomplete."}
          action={
            <Link to="/browse" className="btn btn--primary">
              Browse the catalogue
            </Link>
          }
        />
      </div>
    );
  }

  const currentFilm: Film = film;
  const rating = taste.ratings[currentFilm.id];
  const saved = taste.watchlist.includes(currentFilm.id);
  const similar: RowItem[] = picks
    .map((pick: Pick): RowItem | null => {
      const similarFilm = byId.get(pick.id);
      return similarFilm ? { film: similarFilm, pick } : null;
    })
    .filter((item): item is RowItem => item !== null);

  const rememberedPool = eligibleSurprises(
    readSurprisePool()
      .map((filmId) => byId.get(filmId))
      .filter((candidate): candidate is Film => Boolean(candidate)),
    taste.ratings,
    taste.watchlist,
    currentFilm.id,
  );
  const similarPool = eligibleSurprises(
    picks
      .map((pick) => byId.get(pick.id))
      .filter((candidate): candidate is Film => Boolean(candidate)),
    taste.ratings,
    taste.watchlist,
    currentFilm.id,
  );
  const fallbackPool = eligibleSurprises(
    (catalogue?.films ?? []).filter(
      (candidate) => candidate.voteCount >= 250 && candidate.voteAverage >= 6.4,
    ),
    taste.ratings,
    taste.watchlist,
    currentFilm.id,
  );
  const surpriseCandidates =
    [rememberedPool, similarPool, fallbackPool].find(
      (candidates) => candidates.length > 0,
    ) ?? [];
  const canSurprise = surpriseCandidates.length > 0;
  const backToBrowse = browseReturnHref();

  function surpriseAgain() {
    const picked = pickSurprise(surpriseCandidates);
    if (!picked) return;
    rememberSurprisePool(surpriseCandidates.map((candidate) => candidate.id));
    navigate(`/film/${picked.id}`);
  }

  return (
    <div className="page page--film">
      <section className="detail-hero container" aria-labelledby="film-title">
        <div className="detail-hero__media">
          <FilmBackdrop film={film} />
          <span className="detail-hero__wash" />
        </div>
        <div className="detail-hero__content">
          <div className="detail-topline">
            <Link to={backToBrowse} className="back-link">
              <ArrowLeftIcon size={16} /> Back to browse
            </Link>
            <button
              type="button"
              className="btn btn--secondary btn--small surprise-again"
              onClick={surpriseAgain}
              disabled={!canSurprise}
              title={
                canSurprise
                  ? "Pick another film for me"
                  : catalogue
                    ? "No unseen films left to surprise you with"
                    : "Loading films…"
              }
            >
              <ShuffleIcon size={15} /> Surprise me again
            </button>
          </div>
          <div className="detail-hero__layout">
            <div className="detail-hero__poster">
              <Poster film={film} size="w500" eager />
              {explanation && explanation.match > 0 && !rating ? (
                <span className="detail-hero__match">{explanation.match}% match</span>
              ) : null}
            </div>
            <div className="detail-hero__copy">
              <p className="eyebrow">Film</p>
              <h1 id="film-title">{film.title}</h1>
              {film.tagline ? <p className="detail-hero__tagline">“{film.tagline}”</p> : null}
              <p className="detail-hero__meta">
                <span>{year(film)}</span>
                <span>{runtime(film.runtime)}</span>
                <span>{genreLine(film, 3)}</span>
                <span className="detail-hero__rating">
                  <StarIcon size={14} /> {film.voteAverage.toFixed(1)}
                  <em>({film.voteCount.toLocaleString()})</em>
                </span>
              </p>
            </div>
            <div className="detail-hero__details">
              <p className="detail-hero__overview">{film.overview}</p>

              <div className="detail-hero__actions">
                <button
                  type="button"
                  className={`btn btn--primary ${rating === 1 ? "is-loved" : ""}`}
                  onClick={() => toggleRating(film, 1)}
                  aria-pressed={rating === 1}
                >
                  <HeartIcon size={18} filled={rating === 1} />
                  {rating === 1 ? "Loved" : "Love this film"}
                </button>
                <button
                  type="button"
                  className={`btn btn--secondary ${saved ? "is-saved" : ""}`}
                  onClick={() => toggleWatchlist(film)}
                  aria-pressed={saved}
                >
                  {saved ? <CheckIcon size={18} /> : <BookmarkIcon size={18} />}
                  {saved ? "Saved" : "Watchlist"}
                </button>
                {film.trailerKey ? (
                  <button type="button" className="btn btn--secondary" onClick={() => setTrailerOpen(true)}>
                    <PlayIcon size={16} /> Trailer
                  </button>
                ) : null}
                <button
                  type="button"
                  className={`btn btn--ghost ${rating === -1 ? "is-passed" : ""}`}
                  onClick={() => toggleRating(film, -1)}
                  aria-pressed={rating === -1}
                >
                  <XIcon size={17} /> {rating === -1 ? "Not for me" : "Not interested"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="container detail-body">
        <div className="detail-main">
          <section className={`fit-card ${rating === 1 ? "fit-card--loved" : rating === -1 ? "fit-card--passed" : ""}`}>
            <div className="fit-card__head">
              <div>
                <p className="eyebrow">Why this fits</p>
                <h2>
                  {rating === 1
                    ? "One of your films."
                    : rating === -1
                      ? "Noted — fewer like this."
                      : explanation
                        ? "The threads it shares with your taste"
                        : explainError
                          ? "We couldn't read the threads"
                          : "Build a little taste first"}
                </h2>
              </div>
              {explanation && explanation.match > 0 && !rating ? (
                <span className="fit-card__score">{explanation.match}% match</span>
              ) : null}
            </div>
            {rating === 1 ? (
              <p className="fit-card__body">
                You loved this one, so Matinee will use its director, cast, and keywords to find
                its neighbours. The rest of your feed is already adjusting.
              </p>
            ) : rating === -1 ? (
              <p className="fit-card__body">
                We&apos;ll show fewer films with this shape. You can undo it any time by tapping
                “Not for me” again.
              </p>
            ) : explanation && explanation.reasons.length ? (
              <ul className="reasons">
                {explanation.reasons.map((reason) => (
                  <li key={reason}>
                    <CheckIcon size={15} /> {reason}
                  </li>
                ))}
              </ul>
            ) : explaining ? (
              <div className="reasons-loading">
                <Skeleton className="skeleton--line" />
                <Skeleton className="skeleton--line skeleton--short" />
              </div>
            ) : explainError ? (
              <div className="fit-card__body">
                <p>{explainError} Your ratings are safe.</p>
                <button type="button" className="btn btn--secondary btn--small" onClick={retryExplain}>
                  Try again
                </button>
              </div>
            ) : explanation ? (
              <div className="fit-card__body">
                <p>
                  No single strong thread connects this film to your taste yet. The catalogue may be
                  thin here, or this film may simply sit outside your usual patterns.
                </p>
              </div>
            ) : (
              <div className="fit-card__body">
                <p>
                  Love a film and this space will explain the exact lines between this film and your
                  taste.
                </p>
                <Link to="/" className="text-link">
                  Find your first film
                </Link>
              </div>
            )}
            {explanation?.because ? (
              <p className="fit-card__because">
                <HeartIcon size={14} filled /> Because you loved {explanation.because.title}
              </p>
            ) : null}
          </section>

          <section className="detail-section">
            <div className="detail-section__head">
              <div>
                <p className="eyebrow">The people</p>
                <h2>Cast &amp; crew</h2>
              </div>
            </div>
            <div className="credits">
              {film.director ? (
                <div className="credit">
                  <span className="credit__role">Director</span>
                  <span className="credit__name">{film.director}</span>
                </div>
              ) : null}
              {film.cast.slice(0, 6).map((name) => (
                <div className="credit" key={name}>
                  <span className="credit__role">Cast</span>
                  <span className="credit__name">{name}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="detail-section">
            <div className="detail-section__head">
              <div>
                <p className="eyebrow">The details</p>
                <h2>About this film</h2>
              </div>
            </div>
            <dl className="detail-facts">
              <div>
                <dt>Released</dt>
                <dd>{formatDate(film.releaseDate)}</dd>
              </div>
              <div>
                <dt>Runtime</dt>
                <dd>{runtime(film.runtime)}</dd>
              </div>
              <div>
                <dt>Language</dt>
                <dd>{languageName(film.language)}</dd>
              </div>
              <div>
                <dt>Genres</dt>
                <dd>
                  {film.genres.map((genre) => (
                    <Link key={genre} to={`/browse?genre=${encodeURIComponent(genre)}`} className="fact-link">
                      {genre}
                    </Link>
                  ))}
                </dd>
              </div>
            </dl>
            <a
              className="tmdb-link"
              href={`https://www.themoviedb.org/movie/${film.id}`}
              target="_blank"
              rel="noreferrer"
            >
              View on TMDB <ExternalIcon size={14} />
            </a>
          </section>
        </div>

        <aside className="detail-aside">
          <ProviderBadges film={film} providers={providers} region={taste.region} onRegionChange={setRegion} />
          <section className="aside-card">
            <p className="eyebrow">In your library</p>
            <h2>{rating === 1 ? "Loved" : rating === -1 ? "Passed" : saved ? "Saved for later" : "Not rated yet"}</h2>
            <p>
              {rating === 1
                ? "This film is shaping your recommendations."
                : rating === -1
                  ? "This film won't appear in your picks."
                  : saved
                    ? "It's in your watchlist, ready when you are."
                    : "A quick heart helps Matinee understand what you like."}
            </p>
            <div className="aside-card__actions">
              {!rating ? (
                <button type="button" className="btn btn--primary btn--small" onClick={() => toggleRating(film, 1)}>
                  <HeartIcon size={16} /> Love this
                </button>
              ) : null}
              {!saved ? (
                <button type="button" className="btn btn--secondary btn--small" onClick={() => toggleWatchlist(film)}>
                  <BookmarkIcon size={16} /> Save
                </button>
              ) : null}
            </div>
          </section>
        </aside>
      </div>

      {similarError ? (
        <div className="container">
          <div className="inline-error" role="alert">
            <div>
              <strong>Couldn&apos;t load similar films.</strong>
              <p>{similarError}</p>
            </div>
            <button type="button" className="btn btn--secondary btn--small" onClick={retrySimilar}>
              Try again
            </button>
          </div>
        </div>
      ) : null}

      {similar.length ? (
        <div className="container">
          <FilmRow title="More like this" subtitle="The nearest neighbours in the catalogue." items={similar} />
        </div>
      ) : null}

      <TrailerModal open={trailerOpen} title={film.title} trailerKey={film.trailerKey} onClose={() => setTrailerOpen(false)} />
    </div>
  );
}

function FilmBackdrop({ film }: { film: Film }) {
  const src = backdrop(film, "w1280") ?? image(film.posterPath, "w500");
  if (!src) return null;
  return <img className="detail-hero__image" src={src} alt="" fetchPriority="high" />;
}

function FilmSkeleton() {
  return (
    <div className="container page">
      <div className="detail-skeleton">
        <Skeleton className="skeleton--detail-hero" />
        <div className="detail-skeleton__row">
          <Skeleton className="skeleton--poster-large" />
          <div>
            <Skeleton className="skeleton--line skeleton--wide" />
            <Skeleton className="skeleton--line" />
            <Skeleton className="skeleton--line skeleton--short" />
          </div>
        </div>
      </div>
    </div>
  );
}

function formatDate(value: string): string {
  if (!value) return "Unknown";
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(date);
}

function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}
