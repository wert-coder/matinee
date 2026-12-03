import { HeartIcon, CheckIcon } from "../icons";
import { Link } from "../router";
import { toggleRating, useTaste } from "../store";
import type { Film } from "../types";
import { Poster } from "./Poster";

export function TasteStarter({ films }: { films: Film[] }) {
  const taste = useTaste();
  const loves = Object.values(taste.ratings).filter((value) => value === 1).length;
  const remaining = Math.max(0, 3 - loves);

  if (!films.length) return null;

  return (
    <section className="starter" aria-labelledby="starter-title">
      <div className="starter__intro">
        <p className="eyebrow">Start here</p>
        <h2 id="starter-title">
          Pick three.
          <br />
          We&apos;ll do the rest.
        </h2>
        <p>
          Love a few films and Matinee starts reading the threads between them — the
          directors, moods, eras, and strange little details. No quiz.
        </p>
        <div className="starter__progress" aria-label={`${Math.min(loves, 3)} of 3 films loved`}>
          {[0, 1, 2].map((index) => (
            <span key={index} className={`starter__pip ${loves > index ? "is-filled" : ""}`}>
              {loves > index ? <CheckIcon size={13} /> : index + 1}
            </span>
          ))}
          <span className="starter__progress-copy">
            {remaining > 0 ? `${remaining} more to see your taste` : "Taste found. Keep going."}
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
