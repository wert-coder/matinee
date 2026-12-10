import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { AuthModal } from "./components/AuthModal";
import { SearchPalette } from "./components/SearchPalette";
import { PageSkeleton } from "./components/Skeleton";
import { ToastHost } from "./components/ToastHost";
import { BookmarkIcon, CompassIcon, GridIcon, HeartIcon, SearchIcon, UserIcon } from "./icons";
import { Link, useLocation } from "./router";
import { hydrate, ratingCount, useTaste } from "./store";

const Browse = lazy(() => import("./pages/Browse").then((module) => ({ default: module.Browse })));
const Discover = lazy(() =>
  import("./pages/Discover").then((module) => ({ default: module.Discover })),
);
const Film = lazy(() => import("./pages/Film").then((module) => ({ default: module.Film })));
const HowItWorks = lazy(() =>
  import("./pages/HowItWorks").then((module) => ({ default: module.HowItWorks })),
);
const Taste = lazy(() => import("./pages/Taste").then((module) => ({ default: module.Taste })));
const Watchlist = lazy(() =>
  import("./pages/Watchlist").then((module) => ({ default: module.Watchlist })),
);

const GITHUB_URL = "https://github.com/wert-coder/matinee";

export function App() {
  const { pathname: path } = useLocation();
  const taste = useTaste();
  const [searchOpen, setSearchOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const count = ratingCount(taste);

  useEffect(() => {
    void hydrate();
  }, []);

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
      if (event.key === "/" && !typing && !searchOpen && !accountOpen) {
        event.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (event.key === "Escape") {
        setSearchOpen(false);
        setAccountOpen(false);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen, accountOpen]);

  useEffect(() => {
    if (path.startsWith("/film/")) return;
    if (path === "/browse") document.title = "Browse films — Matinee";
    else if (path === "/watchlist") document.title = "Watchlist — Matinee";
    else if (path === "/taste") document.title = "Your taste — Matinee";
    else if (path === "/how-it-works") document.title = "How Matinee works";
    else document.title = "Matinee — Find your next favorite film";
  }, [path]);

  const filmMatch = path.match(/^\/film\/(\d+)$/);
  const filmId = filmMatch ? Number(filmMatch[1]) : null;

  const accountName = taste.user
    ? taste.user.email.split("@")[0]
    : taste.ownerId
      ? "Account"
      : "Guest";
  const accountStatus = taste.authExpired
    ? "Sign in again"
    : taste.user
      ? taste.syncError
        ? "Not synced"
        : taste.saving || taste.outbox.length
          ? "Saving…"
          : "Synced"
      : taste.ownerId
        ? "Not synced"
        : "Save your taste";
  const accountLabel = taste.authExpired
    ? `${accountName} session expired, sign in again`
    : taste.user
      ? `${accountName} ${accountStatus}, account for ${taste.user.email}`
      : `${accountName} ${accountStatus}, account menu`;

  let page = <NotFound />;
  if (path === "/") page = <Discover />;
  else if (path === "/browse") page = <Browse />;
  else if (path === "/watchlist") page = <Watchlist />;
  else if (path === "/taste") page = <Taste />;
  else if (path === "/how-it-works") page = <HowItWorks />;
  else if (filmId !== null) page = <Film key={filmId} id={filmId} />;

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <header className="topbar">
        <div className="topbar__inner">
          <Link to="/" className="wordmark" aria-label="Matinee, home">
            Matinee<span aria-hidden="true">.</span>
          </Link>

          <nav className="topnav" aria-label="Primary">
            <NavLink to="/" label="Discover" active={path === "/"} />
            <NavLink to="/browse" label="Browse" active={path === "/browse" || filmId !== null} />
            <NavLink to="/watchlist" label="Watchlist" active={path === "/watchlist"} badge={taste.watchlist.length} />
            <NavLink to="/taste" label="Taste" active={path === "/taste"} badge={count} />
          </nav>

          <div className="topbar__actions">
            <button
              type="button"
              className="search-trigger"
              onClick={() => setSearchOpen(true)}
              aria-label="Search ⌘K for films"
              aria-keyshortcuts="Meta+K Control+K"
              aria-haspopup="dialog"
              aria-expanded={searchOpen}
            >
              <SearchIcon size={18} />
              <span>Search</span>{" "}
              <kbd>⌘K</kbd>
            </button>
            <button
              type="button"
              className="account-trigger"
              onClick={() => setAccountOpen(true)}
              aria-label={accountLabel}
              aria-haspopup="dialog"
              aria-expanded={accountOpen}
            >
              <span className="account-trigger__avatar" aria-hidden="true">
                {taste.user ? taste.user.email.slice(0, 1).toUpperCase() : <UserIcon size={18} />}
              </span>
              <span className="account-trigger__copy">
                <strong>{accountName}</strong>{" "}
                <span>{accountStatus}</span>
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="main" id="main">
        <Suspense fallback={<PageSkeleton />}>{page}</Suspense>
      </main>

      <footer className="site-footer">
        <div className="site-footer__lede">
          <Link to="/" className="wordmark wordmark--footer">
            Matinee<span aria-hidden="true">.</span>
          </Link>
          <p>Find the film you didn&apos;t know you were looking for.</p>
        </div>
        <nav className="site-footer__nav" aria-label="Footer">
          <Link to="/browse">Browse</Link>
          <Link to="/watchlist">Watchlist</Link>
          <Link to="/taste">Taste</Link>
          <Link to="/how-it-works">How it works</Link>
          <a href={GITHUB_URL} target="_blank" rel="noreferrer">
            GitHub
          </a>
        </nav>
        <div className="site-footer__fine">
          <p>
            Film data and posters from{" "}
            <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">
              TMDB
            </a>
            . Streaming data by JustWatch. This product uses the TMDB API but is not endorsed or
            certified by TMDB.
          </p>
          <p>© 2026 Matinee</p>
        </div>
      </footer>

      <nav className="mobile-nav" aria-label="Primary">
        <MobileLink to="/" label="Discover" active={path === "/"} icon={<CompassIcon size={21} />} />
        <MobileLink to="/browse" label="Browse" active={path === "/browse" || filmId !== null} icon={<GridIcon size={20} />} />
        <MobileLink to="/watchlist" label="Saved" active={path === "/watchlist"} icon={<BookmarkIcon size={20} />} badge={taste.watchlist.length} />
        <MobileLink to="/taste" label="Taste" active={path === "/taste"} icon={<HeartIcon size={20} />} badge={count} />
      </nav>

      {searchOpen ? <SearchPalette open onClose={() => setSearchOpen(false)} /> : null}
      <AuthModal open={accountOpen} onClose={() => setAccountOpen(false)} />
      <ToastHost />
    </div>
  );
}

function NavLink({ to, label, active, badge }: { to: string; label: string; active: boolean; badge?: number }) {
  return (
    <Link to={to} className={`topnav__link ${active ? "is-active" : ""}`} aria-current={active ? "page" : undefined}>
      {label}
      {badge ? <span className="topnav__badge">{badge > 99 ? "99+" : badge}</span> : null}
    </Link>
  );
}

function MobileLink({
  to,
  label,
  active,
  icon,
  badge,
}: {
  to: string;
  label: string;
  active: boolean;
  icon: ReactNode;
  badge?: number;
}) {
  return (
    <Link to={to} className={`mobile-nav__item ${active ? "is-active" : ""}`} aria-current={active ? "page" : undefined}>
      <span className="mobile-nav__icon">
        {icon}
        {badge ? <span className="mobile-nav__badge">{badge > 9 ? "9+" : badge}</span> : null}
      </span>
      <span>{label}</span>
    </Link>
  );
}

function NotFound() {
  return (
    <div className="not-found">
      <p className="eyebrow">404</p>
      <h1>That page isn&apos;t in the reel.</h1>
      <p>The address doesn&apos;t point to a film or a page we know. The good stuff is still one click away.</p>
      <div className="not-found__actions">
        <Link to="/" className="btn btn--primary">
          Go to Discover
        </Link>
        <Link to="/browse" className="btn btn--secondary">
          Browse films
        </Link>
      </div>
    </div>
  );
}
