import { useState } from "react";
import type { Movie } from "../types";
import { ArrowLeftIcon, ArrowRightIcon } from "../icons";
import { MovieCard, RecommendationCard } from "./MovieCard";

export function MovieRow({
  eyebrow,
  title,
  items,
}: {
  eyebrow?: string;
  title: string;
  items: { movie: Movie; predicted?: number }[];
}) {
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);

  if (!items.length) return null;

  function scroll(direction: -1 | 1) {
    scroller?.scrollBy({ left: direction * 590, behavior: "smooth" });
  }

  return (
    <section className="film-row">
      <header className="film-row__head">
        <div>
          {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
          <h2 className="film-row__title">{title}</h2>
        </div>
        <div className="film-row__controls">
          <button type="button" className="icon-button" onClick={() => scroll(-1)} aria-label="Scroll left">
            <ArrowLeftIcon />
          </button>
          <button type="button" className="icon-button" onClick={() => scroll(1)} aria-label="Scroll right">
            <ArrowRightIcon />
          </button>
        </div>
      </header>
      <div className="film-row__scroller" ref={setScroller}>
        {items.map(({ movie, predicted }) => (
          <div className="film-row__item" key={movie.id}>
            {predicted === undefined ? (
              <MovieCard movie={movie} />
            ) : (
              <RecommendationCard movie={movie} predicted={predicted} />
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
