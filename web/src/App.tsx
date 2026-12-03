import { useEffect, useState } from "react";
import { compactNumber } from "./format";
import { useMeta } from "./hooks";
import { SearchIcon } from "./icons";
import { Link, usePath } from "./router";
import { hasTasteProfile, ratingCount, useMatinee } from "./store";
import { SearchPalette } from "./components/SearchPalette";
import { Discover } from "./pages/Discover";
import { Film } from "./pages/Film";
import { Films } from "./pages/Films";
import { Method } from "./pages/Method";
import { Taste } from "./pages/Taste";
import { Watchlist } from "./pages/Watchlist";

const GITHUB_URL = "https://github.com/wert-coder/matinee";

export function App() {
  const path = usePath();
  const state = useMatinee();
  const meta = useMeta();
  const [searchOpen, setSearchOpen] = useState(false);
  const count = ratingCount(state);
  const ready = hasTasteProfile(state);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (event.key === "/" && !typing && !searchOpen) {
        event.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (event.key === "Escape") setSearchOpen(false);
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);

  useEffect(() => {
    if (path.startsWith("/film/")) return;
    if (path === "/films") document.title = "Catalogue — Matinee";
    else if (path === "/taste") document.title = "Taste — Matinee";
    else if (path === "/watchlist") document.title = "Watchlist — Matinee";
    else if (path === "/method") document.title = "Method — Matinee";
    else document.title = "Matinee — a film desk";
  }, [path]);

  const filmMatch = path.match(/^\/film\/(\d+)$/);
  const filmId = filmMatch ? Number(filmMatch[1]) : null;

  let page = <NotFound />;
  if (path === "/") page = <Discover />;
  else if (path === "/films") page = <Films />;
  else if (path === "/watchlist") page = <Watchlist />;
  else if (path === "/taste") page = <Taste />;
  else if (path === "/method") page = <Method />;
  else if (filmId !== null) page = <Film id={filmId} />;

  return (
    <div className="app">
      <aside className="rail">
        <Link to="/" className="brand" aria-label="Matinee, home">
          <span className="brand__mark" aria-hidden="true">
            M
          </span>
          <span className="brand__copy">
            <span className="brand__name">Matinee</span>
            <span className="brand__sub">A film desk</span>
          </span>
        </Link>

        <nav className="rail__nav" aria-label="Primary">
          <p className="rail__label">The desk</p>
          <RailLink to="/" index="01" label="Discover" active={path === "/"} />
          <RailLink
            to="/films"
            index="02"
            label="Catalogue"
            meta={meta ? compactNumber(meta.films) : undefined}
            active={path === "/films" || filmId !== null}
          />
          <RailLink
            to="/watchlist"
            index="03"
            label="Watchlist"
            meta={state.watchlist.length ? String(state.watchlist.length) : undefined}
            active={path === "/watchlist"}
          />
          <RailLink
            to="/taste"
            index="04"
            label="Taste"
            meta={count ? String(count) : undefined}
            active={path === "/taste"}
          />
          <p className="rail__label rail__label--second">Reference</p>
          <RailLink
            to="/method"
            index="05"
            label="Method"
            active={path === "/method"}
          />
        </nav>

        <div className="rail__foot">
          <div className="rail__progress" aria-label={`${count} of 5 ratings`}>
            <div className="rail__progress-top">
              <span className="eyebrow">Taste profile</span>
              <span>{count < 5 ? `${count}/5` : "Ready"}</span>
            </div>
            <div className="progress-ticks progress-ticks--small" aria-hidden="true">
              {Array.from({ length: 5 }, (_, index) => (
                <span
                  key={index}
                  className={`progress-tick ${count > index ? "is-filled" : ""}`}
                />
              ))}
            </div>
          </div>
          <p className="fine-print">
            No accounts. No tracking. Ratings stay in this browser.
          </p>
        </div>
      </aside>

      <div className="shell">
        <header className="topbar">
          <Link to="/" className="mobile-brand">
            Matinee
          </Link>
          <button
            type="button"
            className="search-trigger"
            onClick={() => setSearchOpen(true)}
            aria-label="Search films"
          >
            <SearchIcon size={17} />
            <span className="search-trigger__label">Search the catalogue</span>
            <kbd>⌘K</kbd>
          </button>
          <Link
            to={ready ? "/taste" : "/"}
            className="rating-pill"
            aria-label={
              ready ? `${count} films rated, open taste profile` : `${count} of 5 films rated`
            }
          >
            <span className="rating-pill__count">{count}</span>
            <span className="rating-pill__label">{ready ? "rated" : "of 5 rated"}</span>
          </Link>
        </header>

        <main className="main">{page}</main>

        <footer className="site-footer">
          <div>
            <p className="site-footer__mark">Matinee</p>
            <p className="fine-print">
              A private recommender built on MovieLens 25M. No accounts and no
              analytics.
            </p>
          </div>
          <nav aria-label="Footer">
            <Link to="/method">Method</Link>
            <a href={GITHUB_URL} target="_blank" rel="noreferrer">
              GitHub
            </a>
            <a href="https://grouplens.org/datasets/movielens/25m/" target="_blank" rel="noreferrer">
              MovieLens
            </a>
          </nav>
          <span className="fine-print">© 2026</span>
        </footer>
      </div>

      <nav className="mobile-nav" aria-label="Primary">
        <Link to="/" className={`mobile-nav__item ${path === "/" ? "is-active" : ""}`}>
          <span>01</span> Discover
        </Link>
        <Link
          to="/films"
          className={`mobile-nav__item ${path === "/films" || filmId !== null ? "is-active" : ""}`}
        >
          <span>02</span> Films
        </Link>
        <Link
          to="/watchlist"
          className={`mobile-nav__item ${path === "/watchlist" ? "is-active" : ""}`}
        >
          <span>03</span> Saved
        </Link>
        <Link
          to="/taste"
          className={`mobile-nav__item ${path === "/taste" ? "is-active" : ""}`}
        >
          <span>04</span> Taste
        </Link>
      </nav>

      <SearchPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}

function RailLink({
  to,
  index,
  label,
  meta,
  active,
}: {
  to: string;
  index: string;
  label: string;
  meta?: string;
  active: boolean;
}) {
  return (
    <Link
      to={to}
      className={`rail-link ${active ? "is-active" : ""}`}
      aria-current={active ? "page" : undefined}
    >
      <span className="rail-link__index">{index}</span>
      <span className="rail-link__label">{label}</span>
      {meta ? <span className="rail-link__meta">{meta}</span> : null}
    </Link>
  );
}

function NotFound() {
  return (
    <div className="state-block state-block--page">
      <p className="eyebrow">404</p>
      <h1>This page slipped between the seats.</h1>
      <p>The address does not point to a shelf, a film, or a method note.</p>
      <Link to="/" className="btn">
        Back to the desk
      </Link>
    </div>
  );
}
