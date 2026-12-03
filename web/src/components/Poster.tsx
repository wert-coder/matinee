import { useState } from "react";
import { initials, poster as posterUrl } from "../format";
import type { Film } from "../types";

interface Props {
  film: Pick<Film, "id" | "title" | "posterPath">;
  size?: "w185" | "w342" | "w500";
  className?: string;
  eager?: boolean;
}

export function Poster({ film, size = "w342", className = "", eager = false }: Props) {
  const [failed, setFailed] = useState(false);
  const src = posterUrl(film, size);

  if (!src || failed) {
    return (
      <div className={`poster-fallback poster-fallback--${film.id % 6} ${className}`} aria-label={`${film.title} poster`}>
        <span className="poster-fallback__initials">{initials(film.title)}</span>
        <span className="poster-fallback__title">{film.title}</span>
      </div>
    );
  }

  return (
    <img
      className={`poster-image ${className}`}
      src={src}
      alt={`${film.title} poster`}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}
