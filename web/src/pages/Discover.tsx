import { compactNumber, fullNumber } from "../format";
import { useRecommendations } from "../hooks";
import { ArrowRightIcon, BookmarkIcon } from "../icons";
import { Link } from "../router";
import {
  hasTasteProfile,
  ratingCount,
  setRating,
  toggleWatchlist,
  useMatinee,
} from "../store";
import type { Recommendation } from "../types";
import { MovieRow } from "../components/MovieRow";
import { RecommendationCard } from "../components/MovieCard";
import { Poster } from "../components/Poster";
import { GridSkeleton } from "../components/Skeleton";
import { Stars } from "../components/Stars";
import { Onboarding } from "./Onboarding";

export function Discover() {
  const state = useMatinee();
  const count = ratingCount(state);
  const ready = hasTasteProfile(state);
  const { data, error, updating, retry } = useRecommendations(state, ready);

  if (!ready) return <Onboarding />;

  if (error && !data) {
    return (
      <div className="state-block state-block--page">
        <p className="eyebrow">Connection</p>
        <h1>The shortlist didn’t load.</h1>
        <p>{error}</p>
        <button type="button" className="btn" onClick={retry}>
          Try again
        </button>
        <Link to="/films" className="text-link">
          Browse the catalogue meanwhile <ArrowRightIcon size={14} />
        </Link>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="discover">
        <div className="hero hero--loading" aria-busy="true">
          <div>
            <span className="skeleton-line skeleton-line--eyebrow" />
            <span className="skeleton-line skeleton-line--display" />
            <span className="skeleton-line skeleton-line--display skeleton-line--short" />
            <span className="skeleton-line" style={{ width: "48%" }} />
          </div>
          <div className="poster skeleton-block" />
        </div>
        <GridSkeleton count={8} />
      </div>
    );
  }

  const hero = data.picks[0];
  if (!hero) {
    return (
      <div className="state-block state-block--page">
        <p className="eyebrow">Empty desk</p>
        <h1>No films survived the filters.</h1>
        <p>Clear a few ratings or your watchlist, then try again.</p>
        <Link to="/taste" className="btn">
          Open your taste profile
        </Link>
      </div>
    );
  }

  const savedHero = state.watchlist.includes(hero.movie.id);
  const heroRating = state.ratings[hero.movie.id] ?? 0;
  const shortlist = data.picks.slice(1, 9);
  const profile = data.profile;
  const topGenres = profile.genres.slice(0, 3).map((genre) => genre.name);
  const decade = profile.decades[0];

  return (
    <div className="discover">
      <div className="desk-line">
        <p className="eyebrow">
          Shortlist · from {count} {count === 1 ? "rating" : "ratings"}
        </p>
        <p className={`desk-line__status ${updating ? "is-live" : ""}`}>
          {updating ? "Re-scoring the desk" : `Scored now · ${fullNumber(data.picks.length)} picks`}
        </p>
        <Link to="/method" className="text-link text-link--quiet">
          How this works
        </Link>
      </div>

      <section className="hero" aria-labelledby="hero-title">
        <div className="hero__copy">
          <p className="eyebrow hero__eyebrow">No. 01 · Tonight’s first feature</p>
          <h1
            id="hero-title"
            className={`display hero__title ${hero.movie.title.length > 32 ? "is-long" : ""}`}
          >
            {hero.movie.title}
          </h1>
          <p className="hero__meta">
            {hero.movie.year ?? "n.d."} <span>·</span> {hero.movie.genres.join(", ")}{" "}
            <span>·</span> {compactNumber(hero.movie.ratings)} ratings
          </p>
          {hero.movie.tags.length ? (
            <p className="hero__tags">{hero.movie.tags.slice(0, 4).join(" / ")}</p>
          ) : null}

          <Reason recommendation={hero} topGenre={topGenres[0]} />

          <div className="hero__actions">
            <Link to={`/film/${hero.movie.id}`} className="btn btn--solid">
              Read the case <ArrowRightIcon size={15} />
            </Link>
            <button
              type="button"
              className={`btn ${savedHero ? "btn--selected" : ""}`}
              onClick={() => toggleWatchlist(hero.movie.id)}
              aria-pressed={savedHero}
            >
              <BookmarkIcon filled={savedHero} size={14} />
              {savedHero ? "Saved for later" : "Save for later"}
            </button>
          </div>

          <div className="hero__rate">
            <span className="eyebrow">Seen it?</span>
            <Stars
              value={heroRating}
              onChange={(value) => setRating(hero.movie.id, value)}
              size="md"
              label={`Your rating for ${hero.movie.title}`}
            />
            <span className="hero__rate-note">
              {heroRating ? `You rated it ${heroRating} / 5` : "Rate it to sharpen the next list"}
            </span>
          </div>
        </div>

        <div className="hero__poster-wrap">
          <Link
            to={`/film/${hero.movie.id}`}
            className="hero__poster-link"
            aria-label={`Open ${hero.movie.title}`}
          >
            <Poster movie={hero.movie} className="hero__poster" />
          </Link>
          <div className="pred-stamp">
            <span className="pred-stamp__label">Predicted</span>
            <strong>{hero.predicted.toFixed(1)}</strong>
            <span className="pred-stamp__of">of 5</span>
          </div>
        </div>
      </section>

      <section className="section">
        <header className="section-head">
          <div>
            <p className="eyebrow">The rest of it</p>
            <h2 className="section-title">Tonight’s shortlist</h2>
          </div>
          <div className="section-head__side">
            <span>{updating ? "Refreshing" : `${shortlist.length} more films`}</span>
            <Link to="/method" className="text-link text-link--quiet">
              Why this order
            </Link>
          </div>
        </header>
        <div className="grid grid--four">
          {shortlist.map((pick) => (
            <RecommendationCard
              key={pick.movie.id}
              movie={pick.movie}
              predicted={pick.predicted}
            />
          ))}
        </div>
      </section>

      {data.rows.map((row) => (
        <MovieRow
          key={row.seed.id}
          eyebrow={`Because you rated it ${row.seed.rating}★`}
          title={`More like ${row.seed.title}`}
          items={row.items.map((movie) => ({ movie }))}
        />
      ))}

      <section className="profile-note">
        <div>
          <p className="eyebrow">Working profile</p>
          <p className="profile-note__line">
            {topGenres.length ? topGenres.join(" · ") : "Still taking shape"}
            {decade ? ` · mostly ${decade.decade}s` : ""}
          </p>
        </div>
        <div className="profile-note__side">
          <Link to="/taste" className="text-link">
            Open the full profile <ArrowRightIcon size={14} />
          </Link>
          <span className="fine-print">Ratings are local to this browser.</span>
        </div>
      </section>
    </div>
  );
}

function Reason({ recommendation, topGenre }: { recommendation: Recommendation; topGenre?: string }) {
  const because = recommendation.because;
  if (!because) {
    return (
      <p className="hero__reason">
        Built from your strongest genre{topGenre ? `, ${topGenre.toLowerCase()}` : ""}.
      </p>
    );
  }
  return (
    <p className="hero__reason">
      Because you rated{" "}
      <Link to={`/film/${because.id}`} className="hero__reason-link">
        {because.title}
      </Link>{" "}
      <Stars value={because.rating} readOnly size="sm" />{" "}
      <span className="hero__reason-note">and the model put this close to it.</span>
    </p>
  );
}
