import type { MouseEvent } from "react";
import { genreLine, year } from "../format";
import { HeartIcon, PlusIcon, CheckIcon, XIcon } from "../icons";
import { Link } from "../router";
import { toggleRating, toggleWatchlist, useTaste } from "../store";
import type { Film, Pick } from "../types";
import { Poster } from "./Poster";

interface Props {
  film: Film;
  pick?: Pick;
  showReason?: boolean;
  priority?: boolean;
}

export function FilmCard({ film, pick, showReason = false, priority = false }: Props) {
  const taste = useTaste();
  const rating = taste.ratings[film.id];
  const saved = taste.watchlist.includes(film.id);
  const hasTaste = Object.keys(taste.ratings).length > 0;

  function rate(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    toggleRating(film, 1);
  }

  function pass(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    toggleRating(film, -1);
  }

  function save(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    toggleWatchlist(film);
  }

  return (
    <article className={`film-card ${rating === 1 ? "is-loved" : ""} ${rating === -1 ? "is-passed" : ""}`}>
      <div className="film-card__media">
        <Link to={`/film/${film.id}`} className="film-card__link" aria-label={`${film.title}, ${year(film)}`}>
          <Poster film={film} size="w342" className="film-card__poster" eager={priority} />
        </Link>
        <div className="film-card__tools">
          <button
            type="button"
            className={`icon-button icon-button--overlay ${rating === 1 ? "is-active" : ""}`}
            aria-label={rating === 1 ? `Remove love for ${film.title}` : `Love ${film.title}`}
            aria-pressed={rating === 1}
            onClick={rate}
            title={rating === 1 ? "Remove from loved" : "Love this"}
          >
            <HeartIcon size={17} filled={rating === 1} />
          </button>
          <button
            type="button"
            className={`icon-button icon-button--overlay ${saved ? "is-saved" : ""}`}
            aria-label={saved ? `Remove ${film.title} from watchlist` : `Save ${film.title} to watchlist`}
            aria-pressed={saved}
            onClick={save}
            title={saved ? "Remove from watchlist" : "Save to watchlist"}
          >
            {saved ? <CheckIcon size={17} /> : <PlusIcon size={17} />}
          </button>
          <button
            type="button"
            className={`icon-button icon-button--overlay ${rating === -1 ? "is-active" : ""}`}
            aria-label={rating === -1 ? `Remove not-for-me for ${film.title}` : `Not for me: ${film.title}`}
            aria-pressed={rating === -1}
            onClick={pass}
            title={rating === -1 ? "Remove not-for-me" : "Not for me"}
          >
            <XIcon size={16} />
          </button>
        </div>
        {pick && hasTaste && pick.match > 0 ? (
          <span className="film-card__match">{pick.match}% match</span>
        ) : null}
        {rating === -1 ? (
          <span className="film-card__status">
            <XIcon size={12} /> Not for me
          </span>
        ) : null}
      </div>
      <div className="film-card__body">
        <Link to={`/film/${film.id}`} className="film-card__title">
          {film.title}
        </Link>
        <p className="film-card__meta">
          <span>{year(film)}</span>
          <span>{genreLine(film)}</span>
          <span className="film-card__rating">★ {film.voteAverage.toFixed(1)}</span>
        </p>
        {showReason && pick?.because ? (
          <p className="film-card__reason">{pick.because.reason}</p>
        ) : null}
      </div>
    </article>
  );
}
