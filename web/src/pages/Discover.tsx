import { Link, navigate } from "../router";
import { starterFilms, useCatalogue } from "../catalogue";
import { backdrop, genreLine, image, runtime, year } from "../format";
import { useRecommendations } from "../hooks";
import {
  BookmarkIcon,
  CheckIcon,
  HeartIcon,
  PlayIcon,
  ShuffleIcon,
  StarIcon,
  XIcon,
} from "../icons";
import { likedFilms, toggleRating, toggleWatchlist, useTaste, watchlistFilms } from "../store";
import { eligibleSurprises, pickSurprise, rememberSurprisePool } from "../surprise";
import type { Film, Pick, RecommendationRow } from "../types";
import { FilmRow, type RowItem } from "../components/FilmRow";
import { PageSkeleton } from "../components/Skeleton";
import { Poster } from "../components/Poster";
import { TasteStarter } from "../components/TasteStarter";
import { EmptyState } from "../components/EmptyState";

export function Discover() {
  const { catalogue, byId, error: catalogueError, retry: retryCatalogue } = useCatalogue();
  const { data, loading, refreshing, error, reload } = useRecommendations();
  const taste = useTaste();
  const loves = Object.values(taste.ratings).filter((value) => value === 1).length;
  const starters = data?.starters?.map((id) => byId.get(id)).filter((film): film is Film => Boolean(film)) ?? [];
  const fallbackStarters = catalogue ? starterFilms(catalogue, 8) : [];
  const starterSet = starters.length ? starters : fallbackStarters;

  if (catalogueError) {
    return (
      <div className="container page">
        <EmptyState
          eyebrow="Offline"
          title="The catalogue didn't load."
          body="Matinee needs the film catalogue once to get started. Check your connection and try again."
          action={
            <button type="button" className="btn btn--primary" onClick={retryCatalogue}>
              Try again
            </button>
          }
        />
      </div>
    );
  }

  if (!catalogue || (loading && !data)) {
    return (
      <div className="container page">
        <PageSkeleton />
      </div>
    );
  }

  const heroPick = data?.hero && data.hero.match > 0 ? data.hero : null;
  const heroFilm = heroPick ? byId.get(heroPick.id) ?? null : null;
  const rows = (data?.rows ?? [])
    .map((row) => ({ ...row, items: resolveRow(row, byId) }))
    .filter((row) => row.items.length >= 2);
  const hasPersonal = rows.some((row) =>
    row.picks.some((pick) => pick.match > 0),
  );
  const firstLove = likedFilms(taste)[0] ?? null;

  const watchlist = watchlistFilms(taste);
  const watchlistRow: RowItem[] = watchlist.slice(0, 12).map((film) => ({ film }));
  const showStarter = loves === 0;
  const personalised = rows.flatMap((row) => row.items.map((item) => item.film));
  const surpriseCandidates = eligibleSurprises(
    personalised.length ? personalised : starterSet,
    taste.ratings,
    taste.watchlist,
  );

  function surprise() {
    const picked = pickSurprise(surpriseCandidates);
    if (!picked) return;
    rememberSurprisePool(surpriseCandidates.map((film) => film.id));
    navigate(`/film/${picked.id}`);
  }

  return (
    <div className="page page--discover">
      {loves > 0 && heroFilm && heroPick ? (
        <PersonalHero film={heroFilm} pick={heroPick} />
      ) : loves === 0 ? (
        <WelcomeHero films={starterSet} />
      ) : null}

      {showStarter ? (
        <div className="container" id="starter">
          <TasteStarter films={starterSet} />
        </div>
      ) : (
        <div className="container">
          <div className="taste-strip">
            <div className="taste-strip__copy">
              <span className="taste-strip__icon">
                <HeartIcon size={16} filled />
              </span>
              <div>
                <p className="eyebrow">
                  Your taste {refreshing ? <span className="inline-loading">updating</span> : null}
                </p>
                <div className="taste-strip__signals">
                  {tasteSignals(data).map((signal) => (
                    <span className="signal" key={signal}>
                      {signal}
                    </span>
                  ))}
                  {!tasteSignals(data).length ? (
                    <span>{error ? "Feed unavailable" : "Still taking shape"}</span>
                  ) : null}
                </div>
              </div>
            </div>
            <div className="taste-strip__actions">
              <button
                type="button"
                className="btn btn--ghost btn--small"
                onClick={surprise}
                disabled={!surpriseCandidates.length}
                title={
                  surpriseCandidates.length
                    ? "Pick a film from your feed"
                    : "You've already rated or saved every film in your feed"
                }
              >
                <ShuffleIcon size={16} /> Surprise me
              </button>
              <Link to="/taste" className="text-link">
                Tune your taste
              </Link>
            </div>
          </div>
        </div>
      )}

      {loves > 0 && !error && !heroFilm && !hasPersonal && firstLove ? (
        <div className="container">
          <TasteNote film={firstLove} loves={loves} />
        </div>
      ) : null}

      {error ? (
        <div className="container">
          <div className="inline-error" role="alert">
            <div>
              <strong>Your picks didn&apos;t refresh.</strong>
              <p>
                {error}{" "}
                {data ? "The films below are from your last update." : "Nothing has been lost — try again."}
              </p>
            </div>
            <button type="button" className="btn btn--secondary btn--small" onClick={reload}>
              Try again
            </button>
          </div>
        </div>
      ) : null}

      <div className="container">
        {watchlistRow.length ? (
          <FilmRow
            title="Your watchlist"
            subtitle="Saved for the right night."
            items={watchlistRow}
            seeAllHref="/watchlist"
          />
        ) : null}

        {rows.map((row, index) => (
          <FilmRow
            key={row.key}
            title={row.title}
            subtitle={row.subtitle}
            items={row.items}
            showReason={row.picks.some((pick) => pick.match > 0 && Boolean(pick.because))}
            note={
              row.picks.length === 2 && row.picks.some((pick) => pick.match > 0)
                ? "Only two films in the catalogue share strong enough evidence with this one. Love another film to widen the net."
                : undefined
            }
            priority={index === 0}
          />
        ))}

        {!rows.length && !error ? (
          <div className="discover-empty">
            <EmptyState
              eyebrow="A blank reel"
              title="Love a film to start the engine."
              body="Tap a heart on any film. Matinee will begin building a taste profile and a feed around it immediately."
              action={
                <Link to="/browse" className="btn btn--primary">
                  Find a film
                </Link>
              }
            />
          </div>
        ) : null}
      </div>

      <div className="container">
        <DiscoveryFooter refreshing={refreshing} onRefresh={reload} />
      </div>
    </div>
  );
}

function resolveRow(row: RecommendationRow, byId: Map<number, Film>): RowItem[] {
  return row.picks
    .map((pick): RowItem | null => {
      const film = byId.get(pick.id);
      return film ? { film, pick } : null;
    })
    .filter((item): item is RowItem => item !== null);
}

function tasteSignals(data: ReturnType<typeof useRecommendations>["data"]): string[] {
  if (!data) return [];
  const signals = [
    ...data.taste.genres.slice(0, 2).map((item) => item.name),
    ...data.taste.keywords.slice(0, 2).map((item) => item.name),
    ...data.taste.directors.slice(0, 1).map((item) => item.name),
  ];
  return [...new Set(signals.filter(Boolean))].slice(0, 5);
}

function HeroBackdrop({ film }: { film: Film }) {
  const src = backdrop(film, "w1280") ?? image(film.posterPath, "w500");
  return (
    <>
      {src ? <img className="hero__backdrop" src={src} alt="" fetchPriority="high" /> : null}
      <span className="hero__wash" />
    </>
  );
}

function PersonalHero({ film, pick }: { film: Film; pick: Pick }) {
  const taste = useTaste();
  const loved = taste.ratings[film.id] === 1;
  const passed = taste.ratings[film.id] === -1;
  const saved = taste.watchlist.includes(film.id);

  return (
    <section className="hero container" aria-labelledby="hero-title">
      <div className="hero__media">
        <HeroBackdrop film={film} />
        <div className="hero__grain" aria-hidden="true" />
      </div>
      <div className="hero__content">
        <div className="hero__eyebrow">
          <span className="eyebrow">
            <span className="eyebrow-dot" /> Tonight&apos;s pick
          </span>
          <span className="match-pill">{pick.match}% match</span>
        </div>
        <h1 className="hero__title" id="hero-title">
          {film.title}
        </h1>
        <p className="hero__meta">
          <span>{year(film)}</span>
          <span>{runtime(film.runtime)}</span>
          <span>{genreLine(film, 3)}</span>
          <span className="hero__rating">
            <StarIcon size={13} /> {film.voteAverage.toFixed(1)}
          </span>
        </p>
        <p className="hero__overview">{film.overview}</p>
        {pick.because ? (
          <p className="hero__because">
            <HeartIcon size={15} filled />
            <span>{pick.because.reason}</span>
          </p>
        ) : null}
        <div className="hero__actions">
          <Link to={`/film/${film.id}`} className="btn btn--primary">
            More about this film
          </Link>
          <button
            type="button"
            className={`btn btn--secondary ${loved ? "is-loved" : ""}`}
            onClick={() => toggleRating(film, 1)}
            aria-pressed={loved}
          >
            <HeartIcon size={17} filled={loved} /> {loved ? "Loved" : "Love this"}
          </button>
          <button
            type="button"
            className={`icon-button icon-button--hero ${saved ? "is-saved" : ""}`}
            onClick={() => toggleWatchlist(film)}
            aria-label={saved ? `Remove ${film.title} from watchlist` : `Save ${film.title} to watchlist`}
            aria-pressed={saved}
          >
            {saved ? <CheckIcon size={19} /> : <BookmarkIcon size={19} />}
          </button>
          {film.trailerKey ? (
            <Link to={`/film/${film.id}`} className="icon-button icon-button--hero" aria-label={`More about ${film.title}`}>
              <PlayIcon size={17} />
            </Link>
          ) : null}
          <button
            type="button"
            className={`icon-button icon-button--hero ${passed ? "is-passed" : ""}`}
            onClick={() => toggleRating(film, -1)}
            aria-label={passed ? `Remove not-for-me for ${film.title}` : `Not for me`}
            aria-pressed={passed}
            title="Not for me"
          >
            <XIcon size={18} />
          </button>
        </div>
      </div>
      <Link to={`/film/${film.id}`} className="hero__poster" aria-label={`Open ${film.title}`}>
        <Poster film={film} size="w342" eager />
        <span className="hero__poster-match">{pick.match}%</span>
      </Link>
    </section>
  );
}

function TasteNote({ film, loves }: { film: Film; loves: number }) {
  return (
    <div className="taste-note">
      <div>
        <p className="eyebrow">Taste noted</p>
        <p>
          Nothing in the catalogue shares enough evidence with{" "}
          <strong>{loves === 1 ? film.title : "the films you love"}</strong> yet. Love
          another film to widen the net — for now, here&apos;s an editorial shelf to
          browse.
        </p>
      </div>
      <Link to="/browse" className="btn btn--secondary btn--small">
        Browse films
      </Link>
    </div>
  );
}

function WelcomeHero({ films }: { films: Film[] }) {
  const first = films[0];
  if (!first) return null;
  const stack = films.slice(0, 3);

  return (
    <section className="hero hero--welcome container" aria-labelledby="welcome-title">
      <div className="hero__media">
        <HeroBackdrop film={first} />
        <div className="hero__grain" aria-hidden="true" />
      </div>
      <div className="hero__content">
        <p className="eyebrow">
          <span className="eyebrow-dot" /> A better way to find a film
        </p>
        <h1 className="hero__title hero__title--welcome" id="welcome-title">
          Find something
          <br />
          worth staying in for.
        </h1>
        <p className="hero__overview hero__overview--welcome">
          Love one film. Matinee reads the threads between it and everything else — the directors,
          moods, eras, and strange little details — then builds a feed that gets sharper with every
          tap.
        </p>
        <div className="hero__actions">
          <a href="#starter" className="btn btn--primary">
            Find your first film
          </a>
          <Link to="/browse" className="btn btn--secondary">
            Browse everything
          </Link>
        </div>
        <p className="hero__fine">No quiz. No account required. One heart is enough.</p>
      </div>
      <div className="hero__stack" aria-label="A few films to start with">
        <p className="hero__stack-label">Start with one of these</p>
        <div className="hero__stack-posters">
          {stack.map((film, index) => (
            <Link
              to={`/film/${film.id}`}
              className={`hero__stack-poster hero__stack-poster--${index}`}
              key={film.id}
              aria-label={`Open ${film.title}`}
            >
              <Poster film={film} size="w342" eager={index === 0} />
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

function DiscoveryFooter({ refreshing, onRefresh }: { refreshing: boolean; onRefresh: () => void }) {
  return (
    <div className="discovery-footer">
      <p>
        Your feed is built from your ratings, not from what everyone else is watching. Tap a heart
        or an <XIcon size={12} /> to change it.
      </p>
      <button type="button" className="text-link" onClick={onRefresh} disabled={refreshing}>
        {refreshing ? "Refreshing…" : "Refresh picks"}
      </button>
    </div>
  );
}
