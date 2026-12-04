import { useCatalogue } from "../catalogue";
import { regionName } from "../format";
import { BookmarkIcon, ShuffleIcon } from "../icons";
import { Link, navigate } from "../router";
import { useTaste, watchlistFilms } from "../store";
import { EmptyState } from "../components/EmptyState";
import { FilmCard } from "../components/FilmCard";
import { RowSkeleton } from "../components/Skeleton";

export function Watchlist() {
  const { catalogue, error, retry } = useCatalogue();
  const taste = useTaste();
  const films = watchlistFilms(taste);

  function pickOne() {
    if (!films.length) return;
    const film = films[Math.floor(Math.random() * films.length)];
    if (film) navigate(`/film/${film.id}`);
  }

  return (
    <div className="page page--watchlist">
      <div className="container">
        <header className="page-head">
          <div>
            <p className="eyebrow">Watchlist</p>
            <h1>Saved for the right night.</h1>
            <p className="page-head__lede">
              {films.length
                ? `${films.length} ${films.length === 1 ? "film" : "films"} waiting. Streaming availability is shown on each film page for ${regionName(taste.region)}.`
                : "A place for the films you want to remember. Add one from anywhere in Matinee."}
            </p>
          </div>
          {films.length ? (
            <button type="button" className="btn btn--primary" onClick={pickOne}>
              <ShuffleIcon size={17} /> Pick one for tonight
            </button>
          ) : null}
        </header>

        {!catalogue && error ? (
          <EmptyState
            eyebrow="Couldn't load"
            title="The shelves didn't arrive."
            body={error}
            icon={<BookmarkIcon size={28} />}
            action={
              <button type="button" className="btn btn--primary" onClick={retry}>
                Try again
              </button>
            }
          />
        ) : !catalogue ? (
          <RowSkeleton cards={6} />
        ) : films.length ? (
          <>
            <div className="film-grid">
              {films.map((film, index) => (
                <FilmCard key={film.id} film={film} priority={index < 8} />
              ))}
            </div>
            <div className="watchlist-note">
              <BookmarkIcon size={16} />
              <p>
                Tap the check on a poster to remove it. Your watchlist syncs with your account when
                you&apos;re signed in.
              </p>
              <Link to="/browse" className="text-link">
                Add another film
              </Link>
            </div>
          </>
        ) : (
          <EmptyState
            eyebrow="Nothing saved yet"
            title="A shortlist is a good place to start."
            body="When a poster catches your eye, tap the bookmark. It lands here, with where to watch it when you're ready."
            icon={<BookmarkIcon size={28} />}
            action={
              <Link to="/browse" className="btn btn--primary">
                Browse films
              </Link>
            }
          />
        )}
      </div>
    </div>
  );
}
