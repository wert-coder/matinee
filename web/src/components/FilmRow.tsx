import { useRef } from "react";
import type { Film, Pick } from "../types";
import { ChevronLeftIcon, ChevronRightIcon } from "../icons";
import { Link } from "../router";
import { FilmCard } from "./FilmCard";

export interface RowItem {
  film: Film;
  pick?: Pick;
}

interface Props {
  title: string;
  subtitle?: string | null;
  items: RowItem[];
  showReason?: boolean;
  seeAllHref?: string;
  priority?: boolean;
  note?: string;
}

export function FilmRow({ title, subtitle, items, showReason = false, seeAllHref, priority = false, note }: Props) {
  const scroller = useRef<HTMLDivElement>(null);

  if (!items.length) return null;

  function scroll(direction: number) {
    const node = scroller.current;
    if (!node) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    node.scrollBy({
      left: direction * Math.max(320, node.clientWidth * 0.78),
      behavior: reduced ? "auto" : "smooth",
    });
  }

  return (
    <section className="film-row">
      <div className="section-head">
        <div>
          <h2>{title}</h2>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        <div className="section-head__tools">
          {seeAllHref ? (
            <Link to={seeAllHref} className="text-link">
              See all
            </Link>
          ) : null}
          <div className="row-arrows">
            <button type="button" className="icon-button icon-button--quiet" onClick={() => scroll(-1)} aria-label="Scroll left">
              <ChevronLeftIcon size={18} />
            </button>
            <button type="button" className="icon-button icon-button--quiet" onClick={() => scroll(1)} aria-label="Scroll right">
              <ChevronRightIcon size={18} />
            </button>
          </div>
        </div>
      </div>
      <div className="film-row__scroller" ref={scroller}>
        {items.map(({ film, pick }, index) => (
          <div className="film-row__item" key={film.id}>
            <FilmCard film={film} pick={pick} showReason={showReason} priority={priority && index < 4} />
          </div>
        ))}
        {note ? (
          <div className="film-row__note">
            <p>{note}</p>
            <Link to="/browse" className="text-link">
              Browse films
            </Link>
          </div>
        ) : null}
      </div>
    </section>
  );
}
