import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { catalogueDecades, catalogueGenres, streamingProviders, useCatalogue } from "../catalogue";
import { compact, normalise, plural, regionName } from "../format";
import { SearchIcon, ShuffleIcon, SlidersIcon } from "../icons";
import { navigate, useLocation } from "../router";
import { useTaste } from "../store";
import { eligibleSurprises, pickSurprise, rememberSurprisePool } from "../surprise";
import { FilmCard } from "../components/FilmCard";
import { RowSkeleton } from "../components/Skeleton";
import { EmptyState } from "../components/EmptyState";

type Sort = "popular" | "new" | "rating" | "az";

const PAGE = 60;

function readSort(value: string | null): Sort {
  return value === "new" || value === "rating" || value === "az" ? value : "popular";
}

export function Browse() {
  const { catalogue, error, retry } = useCatalogue();
  const taste = useTaste();
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  const [query, setQuery] = useState(params.get("q") ?? "");
  const deferredQuery = useDeferredValue(query);
  const [genre, setGenre] = useState(params.get("genre") ?? "");
  const [decade, setDecade] = useState(params.get("decade") ?? "");
  const [provider, setProvider] = useState(params.get("provider") ?? "");
  const [sort, setSort] = useState<Sort>(readSort(params.get("sort")));
  const [visible, setVisible] = useState(PAGE);

  // Back/forward can change only the query string. Mirror that into the controls.
  useEffect(() => {
    const next = new URLSearchParams(search);
    setQuery(next.get("q") ?? "");
    setGenre(next.get("genre") ?? "");
    setDecade(next.get("decade") ?? "");
    setProvider(next.get("provider") ?? "");
    setSort(readSort(next.get("sort")));
    setVisible(PAGE);
  }, [search]);

  const genres = useMemo(() => (catalogue ? catalogueGenres(catalogue) : []), [catalogue]);
  const decades = useMemo(() => (catalogue ? catalogueDecades(catalogue) : []), [catalogue]);
  const providers = useMemo(
    () => (catalogue ? streamingProviders(catalogue, taste.region) : []),
    [catalogue, taste.region],
  );
  const providerOptions = useMemo(() => {
    const options = providers.slice(0, 14);
    const selected = providers.find((item) => item.id === Number(provider));
    if (selected && !options.includes(selected)) options.push(selected);
    return options;
  }, [providers, provider]);
  const activeProvider = useMemo(() => {
    if (!provider) return null;
    return providers.some((item) => item.id === Number(provider)) ? Number(provider) : null;
  }, [provider, providers]);

  // A region change can leave a service filter that this region doesn't offer.
  useEffect(() => {
    if (catalogue && provider && activeProvider === null) setProvider("");
  }, [catalogue, provider, activeProvider]);

  const filtered = useMemo(() => {
    if (!catalogue) return [];
    const needle = normalise(deferredQuery);
    // A query made only of punctuation folds to nothing; don't show everything.
    if (!needle && deferredQuery.trim()) return [];
    let films = catalogue.films.filter((film) => {
      if (genre && !film.genres.includes(genre)) return false;
      if (decade && Math.floor((film.year ?? 0) / 10) * 10 !== Number(decade)) return false;
      if (activeProvider !== null && !(film.watch[taste.region]?.f ?? []).includes(activeProvider)) return false;
      if (needle) {
        const haystack = normalise(
          [
            film.title,
            film.director ?? "",
            ...film.cast,
            ...film.genres,
            ...film.keywords,
            String(film.year ?? ""),
          ].join(" "),
        );
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });

    films = [...films];
    if (sort === "new") {
      films.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate) || b.popularity - a.popularity);
    } else if (sort === "rating") {
      films.sort((a, b) => {
        const ar = a.voteAverage * Math.min(1, a.voteCount / 1000);
        const br = b.voteAverage * Math.min(1, b.voteCount / 1000);
        return br - ar;
      });
    } else if (sort === "az") {
      films.sort((a, b) => a.title.localeCompare(b.title));
    } else {
      films.sort((a, b) => b.popularity - a.popularity);
    }
    return films;
  }, [catalogue, deferredQuery, genre, decade, activeProvider, sort, taste.region]);

  const surpriseCandidates = useMemo(
    () => eligibleSurprises(filtered, taste.ratings, taste.watchlist),
    [filtered, taste.ratings, taste.watchlist],
  );
  const surpriseTitle = !filtered.length
    ? "No films match these filters"
    : surpriseCandidates.length
      ? "Pick a film from these results"
      : "You've already rated or saved every film in these results";

  useEffect(() => {
    setVisible(PAGE);
  }, [deferredQuery, genre, decade, provider, sort]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (query) next.set("q", query);
    if (genre) next.set("genre", genre);
    if (decade) next.set("decade", decade);
    if (provider) next.set("provider", provider);
    if (sort !== "popular") next.set("sort", sort);
    const suffix = next.toString() ? `?${next.toString()}` : "";
    // Preserve the router's scroll bookkeeping for this history entry.
    window.history.replaceState({ ...(window.history.state ?? {}) }, "", `/browse${suffix}`);
  }, [query, genre, decade, provider, sort]);

  function reset() {
    setQuery("");
    setGenre("");
    setDecade("");
    setProvider("");
    setSort("popular");
  }

  function surprise() {
    const pool = surpriseCandidates.slice(0, 300);
    const film = pickSurprise(pool);
    if (!film) return;
    rememberSurprisePool(pool.map((entry) => entry.id));
    navigate(`/film/${film.id}`);
  }

  if (error) {
    return (
      <div className="container page">
        <EmptyState
          eyebrow="Offline"
          title="The catalogue didn't load."
          body={error}
          action={
            <button type="button" className="btn btn--primary" onClick={retry}>
              Try again
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="page page--browse">
      <div className="container">
        <header className="page-head">
          <div>
            <p className="eyebrow">Browse</p>
            <h1>Find your next favorite.</h1>
            <p className="page-head__lede">
              {catalogue ? `${compact(catalogue.count)} films` : "A few thousand films"} — new
              releases, modern classics, and the ones you meant to see years ago.
            </p>
          </div>
          <button
            type="button"
            className="btn btn--secondary hide-mobile"
            onClick={surprise}
            disabled={!surpriseCandidates.length}
            title={surpriseTitle}
          >
            <ShuffleIcon size={17} /> Surprise me
          </button>
        </header>

        <div className="filter-bar">
          <label className="field field--search">
            <SearchIcon size={18} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search title, director, actor, mood…"
              aria-label="Search the catalogue"
            />
            {query ? (
              <button type="button" className="field__clear" onClick={() => setQuery("")} aria-label="Clear search">
                ×
              </button>
            ) : null}
          </label>

          <div className="filter-bar__selects">
            <label className="select">
              <SlidersIcon size={15} />
              <span className="sr-only">Sort films</span>
              <select value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
                <option value="popular">Popular</option>
                <option value="new">Newest</option>
                <option value="rating">Top rated</option>
                <option value="az">A–Z</option>
              </select>
            </label>
            <label className="select">
              <span className="sr-only">Decade</span>
              <select value={decade} onChange={(event) => setDecade(event.target.value)}>
                <option value="">Any decade</option>
                {decades.map((value) => (
                  <option key={value} value={value}>
                    {value}s
                  </option>
                ))}
              </select>
            </label>
            <label className="select">
              <span className="sr-only">Streaming service</span>
              <select value={provider} onChange={(event) => setProvider(event.target.value)}>
                <option value="">Any service</option>
                {providerOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="btn btn--ghost btn--small reset-button" onClick={reset}>
              Reset
            </button>
          </div>

          <div className="genre-scroll" aria-label="Filter by genre">
            <button
              type="button"
              className={`chip ${!genre ? "is-active" : ""}`}
              onClick={() => setGenre("")}
              aria-pressed={!genre}
            >
              All genres
            </button>
            {genres.map((name) => (
              <button
                type="button"
                key={name}
                className={`chip ${genre === name ? "is-active" : ""}`}
                onClick={() => setGenre(genre === name ? "" : name)}
                aria-pressed={genre === name}
              >
                {name}
              </button>
            ))}
          </div>
        </div>

        <div className="browse-meta">
          <p>
            {catalogue ? `${plural(filtered.length, "film")} found` : "Loading films…"}
            {activeProvider ? ` on ${providers.find((item) => item.id === activeProvider)?.name ?? "your service"}` : ""}
            {activeProvider ? ` in ${regionName(taste.region)}` : ""}
          </p>
          <button
            type="button"
            className="text-link show-mobile"
            onClick={surprise}
            disabled={!surpriseCandidates.length}
            title={surpriseTitle}
          >
            <ShuffleIcon size={15} /> Surprise me
          </button>
        </div>

        {!catalogue ? (
          <RowSkeleton cards={8} />
        ) : filtered.length ? (
          <>
            <div className="film-grid">
              {filtered.slice(0, visible).map((film, index) => (
                <FilmCard key={film.id} film={film} priority={index < 8} />
              ))}
            </div>
            {visible < filtered.length ? (
              <div className="load-more">
                <button type="button" className="btn btn--secondary" onClick={() => setVisible((value) => value + PAGE)}>
                  Show more films
                </button>
                <span>
                  {visible} of {filtered.length}
                </span>
              </div>
            ) : null}
          </>
        ) : (
          <EmptyState
            eyebrow="Nothing here yet"
            title="No films match that combination."
            body="Try a wider decade, a different service, or a shorter search. The catalogue is large; your filters are just being picky."
            action={
              <button type="button" className="btn btn--primary" onClick={reset}>
                Clear filters
              </button>
            }
          />
        )}
      </div>
    </div>
  );
}

