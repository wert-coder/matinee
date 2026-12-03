import { useTaste } from "../hooks";
import { ArrowRightIcon } from "../icons";
import { Link } from "../router";
import { clearAll, exportPayload, ratingCount, useMatinee, TASTE_THRESHOLD } from "../store";
import { decadeLabel, fullNumber } from "../format";
import { MovieCard } from "../components/MovieCard";

export function Taste() {
  const state = useMatinee();
  const count = ratingCount(state);
  const { data, loading, error, retry } = useTaste(state, count > 0);
  const watchlistCount = state.watchlist.length;

  function download() {
    const blob = new Blob([JSON.stringify(exportPayload(state), null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "matinee-ratings.json";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function reset() {
    if (
      window.confirm(
        "Delete every rating and saved film in this browser? This cannot be undone.",
      )
    ) {
      clearAll();
    }
  }

  if (count === 0) {
    return (
      <div className="state-block state-block--page">
        <p className="eyebrow">The profile</p>
        <h1>No taste data yet.</h1>
        <p>
          Rate five films and this page turns into a working profile: genre
          affinities, decades, and the films carrying the most weight.
        </p>
        <Link to="/" className="btn">
          Start with five films
        </Link>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="state-block state-block--page">
        <p className="eyebrow">Connection</p>
        <h1>The profile didn’t load.</h1>
        <p>{error}</p>
        <button type="button" className="btn" onClick={retry}>
          Try again
        </button>
      </div>
    );
  }

  const profile = data;
  const topDecade = profile?.decades[0];
  const maxAffinity = profile
    ? Math.max(...profile.genres.map((genre) => Math.abs(genre.affinity)), 0.001)
    : 1;
  const maxDecade = profile
    ? Math.max(...profile.decades.map((decade) => decade.count), 1)
    : 1;

  return (
    <div className="taste">
      <header className="page-head">
        <div>
          <p className="eyebrow">The profile</p>
          <h1 className="display page-title">
            Taste, <em>in numbers.</em>
          </h1>
          <p className="lede">
            Built only from the {count} {count === 1 ? "film" : "films"} you have
            rated in this browser. The raw affinities are deviations from your
            own average, shrunk toward zero when the evidence is thin.
          </p>
        </div>
        <Link to="/method" className="text-link">
          How the model works <ArrowRightIcon size={14} />
        </Link>
      </header>

      <div className="stat-row">
        <div className="stat">
          <span className="stat__value">{fullNumber(count)}</span>
          <span className="eyebrow">films rated</span>
        </div>
        <div className="stat">
          <span className="stat__value">
            {profile ? profile.mean.toFixed(2) : "—"}
          </span>
          <span className="eyebrow">average rating</span>
        </div>
        <div className="stat">
          <span className="stat__value">{fullNumber(watchlistCount)}</span>
          <span className="eyebrow">on the shelf</span>
        </div>
        <div className="stat">
          <span className="stat__value">
            {topDecade ? decadeLabel(topDecade.decade) : "—"}
          </span>
          <span className="eyebrow">dominant decade</span>
        </div>
      </div>

      {count < TASTE_THRESHOLD ? (
        <p className="taste-note">
          {TASTE_THRESHOLD - count} more {TASTE_THRESHOLD - count === 1 ? "rating" : "ratings"}{" "}
          and the recommendations stop leaning on the global prior.
        </p>
      ) : null}

      {loading && !profile ? (
        <div className="loading-block">
          <span className="skeleton-line" />
          <span className="skeleton-line" />
          <span className="skeleton-line" style={{ width: "70%" }} />
        </div>
      ) : profile ? (
        <>
          <section className="section taste-grid">
            <div>
              <header className="section-head section-head--tight">
                <div>
                  <p className="eyebrow">Genre affinity</p>
                  <h2 className="section-title">What you reach for</h2>
                </div>
                <span className="section-head__side">± your average</span>
              </header>
              <div className="affinity-chart">
                {profile.genres.map((genre) => {
                  const magnitude = Math.abs(genre.affinity) / maxAffinity;
                  return (
                    <div className="affinity-row" key={genre.name}>
                      <span className="affinity-row__name">{genre.name}</span>
                      <div className="affinity-row__track" aria-hidden="true">
                        <span className="affinity-row__zero" />
                        <span
                          className={`affinity-row__bar ${genre.affinity >= 0 ? "is-positive" : "is-negative"}`}
                          style={{ width: `${magnitude * 50}%` }}
                        />
                      </div>
                      <span className="affinity-row__value">
                        {genre.affinity >= 0 ? "+" : ""}
                        {genre.affinity.toFixed(2)}
                      </span>
                      <span className="affinity-row__count">{genre.count}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <header className="section-head section-head--tight">
                <div>
                  <p className="eyebrow">Decades</p>
                  <h2 className="section-title">When you watch</h2>
                </div>
              </header>
              <div className="decade-chart">
                {[...profile.decades]
                  .sort((a, b) => a.decade - b.decade)
                  .map((decade) => (
                  <div className="decade-row" key={decade.decade}>
                    <span className="decade-row__label">{decadeLabel(decade.decade)}</span>
                    <div className="decade-row__track">
                      <span
                        className="decade-row__bar"
                        style={{ width: `${(decade.count / maxDecade) * 100}%` }}
                      />
                    </div>
                    <span className="decade-row__count">{decade.count}</span>
                  </div>
                ))}
                {profile.decades.length === 0 ? (
                  <p className="empty-note">No decade data for these films.</p>
                ) : null}
              </div>
            </div>
          </section>

          <section className="section">
            <header className="section-head">
              <div>
                <p className="eyebrow">Highest marks</p>
                <h2 className="section-title">The films carrying the profile</h2>
              </div>
            </header>
            <div className="grid grid--five">
              {profile.topRated.map((movie) => (
                <MovieCard key={movie.id} movie={movie} />
              ))}
            </div>
          </section>
        </>
      ) : null}

      <section className="data-panel">
        <div>
          <p className="eyebrow">Your data</p>
          <h2 className="data-panel__title">Local by default.</h2>
          <p>
            Ratings and watchlist entries live in this browser’s local storage.
            The recommendation endpoint is stateless: it scores a request and
            stores nothing. Export a copy if you want one.
          </p>
        </div>
        <div className="data-panel__actions">
          <button type="button" className="btn" onClick={download}>
            Export ratings
          </button>
          <button type="button" className="btn btn--danger" onClick={reset}>
            Reset everything
          </button>
        </div>
      </section>
    </div>
  );
}
