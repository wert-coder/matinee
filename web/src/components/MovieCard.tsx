import { compactNumber } from "../format";
import { BookmarkIcon } from "../icons";
import { Link } from "../router";
import { setRating, toggleWatchlist, useMatinee } from "../store";
import type { Movie } from "../types";
import { Poster } from "./Poster";
import { Stars } from "./Stars";

interface MovieCardProps {
  movie: Movie;
}

export function MovieCard({ movie }: MovieCardProps) {
  const state = useMatinee();
  const rating = state.ratings[movie.id] ?? 0;
  const saved = state.watchlist.includes(movie.id);

  return (
    <article className="card">
      <div className="card__frame">
        <Link
          to={`/film/${movie.id}`}
          className="card__link"
          aria-label={`${movie.title} (${movie.year ?? "year unknown"}), open film`}
        >
          <Poster movie={movie} />
        </Link>
        <button
          type="button"
          className={`card__save ${saved ? "is-saved" : ""}`}
          aria-label={saved ? `Remove ${movie.title} from watchlist` : `Save ${movie.title} to watchlist`}
          aria-pressed={saved}
          onClick={() => toggleWatchlist(movie.id)}
        >
          <BookmarkIcon filled={saved} size={14} />
        </button>
      </div>

      <div className="card__tools">
        <Stars
          value={rating}
          onChange={(value) => setRating(movie.id, value)}
          size="sm"
          label={`Your rating for ${movie.title}`}
        />
        {rating ? (
          <span className="card__metric" title="Your rating">
            {rating.toFixed(1)}
          </span>
        ) : (
          <span className="card__metric" title={`${compactNumber(movie.ratings)} ratings`}>
            {movie.mean.toFixed(1)}
          </span>
        )}
      </div>
    </article>
  );
}

export function RecommendationCard({
  movie,
  predicted,
}: {
  movie: Movie;
  predicted: number;
}) {
  const state = useMatinee();
  const rating = state.ratings[movie.id] ?? 0;
  const saved = state.watchlist.includes(movie.id);

  return (
    <article className="card">
      <div className="card__frame">
        <Link
          to={`/film/${movie.id}`}
          className="card__link"
          aria-label={`${movie.title}, predicted ${predicted.toFixed(1)} out of 5, open film`}
        >
          <Poster movie={movie} />
        </Link>
        <span className="card__prediction" title="Predicted rating for you">
          {predicted.toFixed(1)} <span aria-hidden="true">pred</span>
        </span>
        <button
          type="button"
          className={`card__save ${saved ? "is-saved" : ""}`}
          aria-label={saved ? `Remove ${movie.title} from watchlist` : `Save ${movie.title} to watchlist`}
          aria-pressed={saved}
          onClick={() => toggleWatchlist(movie.id)}
        >
          <BookmarkIcon filled={saved} size={14} />
        </button>
      </div>

      <div className="card__tools">
        <Stars
          value={rating}
          onChange={(value) => setRating(movie.id, value)}
          size="sm"
          label={`Your rating for ${movie.title}`}
        />
        <span className="card__metric" title="Average rating">
          {movie.mean.toFixed(1)}
        </span>
      </div>
    </article>
  );
}
