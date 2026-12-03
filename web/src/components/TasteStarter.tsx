import { HeartIcon, CheckIcon } from "../icons";
import { Link } from "../router";
import { toggleRating, useTaste } from "../store";
import type { Film } from "../types";
import { Poster } from "./Poster";

export function TasteStarter({ films }: { films: Film[] }) {
  const taste = useTaste();
  const loves = Object.values(taste.ratings).filter((value) => value === 1).length;

  if (!films.length) return null;

  return (
    <section className="starter" aria-labelledby="starter-title">
      <div className="starter__intro">
        <p className="eyebrow">Start here</p>
        <h2 id="starter-title">
          Love one.
          <br />
          We&apos;ll take it from there.
        </h2>
        <p>
          One heart is enough. Matinee starts reading the threads between films — the directors,
          moods, eras, and strange little details. Every tap after that sharpens the feed.
        </p>
        <div className="starter__progress" aria-label="One loved film is enough to start">
          <span className={`starter__pip ${loves > 0 ? "is-filled" : ""}`}>
            {loves > 0 ? <CheckIcon size={13} /> : <HeartIcon size={13} />}
          </span>
          <span className="starter__progress-copy">
            {loves > 0 ? "Taste found. Keep going." : "One heart is enough to start."}
          </span>
        </div>
        <Link to="/taste" className="text-link">
          See what shapes your taste
        </Link>
      </div>

      <div className="starter__rail">
        {films.slice(0, 8).map((film) => {
          const loved = taste.ratings[film.id] === 1;
          return (
            <div className={`starter__film ${loved ? "is-loved" : ""}`} key={film.id}>
              <Link to={`/film/${film.id}`} className="starter__poster" aria-label={`Open ${film.title}`}>
                <Poster film={film} size="w342" />
                <span className="starter__shade" />
                <span className="starter__name">{film.title}</span>
              </Link>
              <button
                type="button"
                className={`starter__love ${loved ? "is-loved" : ""}`}
                onClick={() => toggleRating(film, 1)}
                aria-label={loved ? `Remove love for ${film.title}` : `Love ${film.title}`}
                aria-pressed={loved}
              >
                <HeartIcon size={17} filled={loved} />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
