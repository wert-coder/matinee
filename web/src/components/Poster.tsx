import { genreLine, yearLabel } from "../format";
import type { Movie } from "../types";

function titleBucket(title: string): string {
  if (title.length <= 14) return "t-xl";
  if (title.length <= 26) return "t-lg";
  if (title.length <= 40) return "t-md";
  return "t-sm";
}

export function Poster({ movie, className = "" }: { movie: Movie; className?: string }) {
  const palette = movie.id % 8;
  const layout = Math.floor(movie.id / 7) % 3;

  return (
    <div
      className={`poster poster--p${palette} poster--l${layout} ${titleBucket(movie.title)} ${className}`.trim()}
      aria-hidden="true"
    >
      <span className="poster__grain" />
      <div className="poster__top">
        <span className="poster__brand">Matinee</span>
        <span>{yearLabel(movie.year)}</span>
      </div>
      <h3 className="poster__title">{movie.title}</h3>
      <div className="poster__foot">
        <span>{genreLine(movie.genres)}</span>
        <span className="poster__score">
          {movie.mean.toFixed(1)}
          <span className="poster__star">★</span>
        </span>
      </div>
      <span className="poster__motif" />
    </div>
  );
}
