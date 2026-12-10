import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { plural, regionName } from "../format";
import {
  DownloadIcon,
  HeartIcon,
  LogOutIcon,
  UserIcon,
  TrashIcon,
} from "../icons";
import { Link } from "../router";
import {
  REGIONS,
  clearRatings,
  downloadExport,
  likedFilms,
  passedFilms,
  setRegion,
  signOut,
  toggleRating,
  useTaste,
} from "../store";
import type { TasteProfile } from "../types";
import { toast } from "../toast";
import { AuthModal } from "../components/AuthModal";
import { EmptyState } from "../components/EmptyState";
import { FilmCard } from "../components/FilmCard";
import { Skeleton } from "../components/Skeleton";

export function Taste() {
  const taste = useTaste();
  const [profile, setProfile] = useState<TasteProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const loves = useMemo(() => likedFilms(taste), [taste]);
  const passes = useMemo(() => passedFilms(taste), [taste]);

  const signature = useMemo(
    () =>
      Object.entries(taste.ratings)
        .sort((a, b) => Number(a[0]) - Number(b[0]))
        .map(([id, value]) => `${id}:${value}`)
        .join(","),
    [taste.ratings],
  );

  useEffect(() => {
    if (!loves.length && !passes.length) {
      setProfile(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(() => {
      api
        .taste(loves, passes, controller.signal)
        .then((response) => {
          if (!controller.signal.aborted) setProfile(response);
        })
        .catch(() => {
          if (!controller.signal.aborted) setProfile(null);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  async function reset() {
    if (!window.confirm("Reset your taste profile? Your watchlist will stay put.")) return;
    await clearRatings();
  }

  const hasTaste = loves.length > 0 || passes.length > 0;

  return (
    <div className="page page--taste">
      <div className="container">
        <header className="page-head">
          <div>
            <p className="eyebrow">Your taste</p>
            <h1>The shape of your taste.</h1>
            <p className="page-head__lede">
              Everything here comes from the films you tap. No demographics, no
              “people like you” — just the patterns in what you actually choose.
            </p>
          </div>
          <Link to="/" className="btn btn--secondary hide-mobile">
            <HeartIcon size={17} /> Find more films
          </Link>
        </header>

        {!hasTaste ? (
          <EmptyState
            eyebrow="A clean slate"
            title="Your taste is still a rumour."
            body="Love a film and this page becomes a portrait of what you gravitate toward — the genres, people, eras, and odd little fixations."
            icon={<HeartIcon size={28} />}
            action={
              <Link to="/" className="btn btn--primary">
                Find your first film
              </Link>
            }
          />
        ) : (
          <>
            <section className="taste-summary">
              <div className="taste-stat">
                <span className="taste-stat__value">{loves.length}</span>
                <span className="taste-stat__label">loved</span>
              </div>
              <div className="taste-stat">
                <span className="taste-stat__value">{passes.length}</span>
                <span className="taste-stat__label">passed</span>
              </div>
              <div className="taste-stat">
                <span className="taste-stat__value">{taste.watchlist.length}</span>
                <span className="taste-stat__label">saved</span>
              </div>
              <div className="taste-summary__signals">
                <p className="eyebrow">The short version</p>
                <p>{summaryLine(profile, loves.length)}</p>
              </div>
            </section>

            <div className="taste-layout">
              <div className="taste-main">
                <section className="taste-section">
                  <div className="taste-section__head">
                    <div>
                      <p className="eyebrow">Signals</p>
                      <h2>What keeps showing up</h2>
                    </div>
                    {taste.ready ? (
                      <span className="taste-section__meta">{plural(Object.keys(taste.ratings).length, "rating")}</span>
                    ) : null}
                  </div>
                  {loading && !profile ? (
                    <div className="signal-loading">
                      <Skeleton className="skeleton--line" />
                      <Skeleton className="skeleton--line skeleton--short" />
                      <Skeleton className="skeleton--line" />
                    </div>
                  ) : profile ? (
                    <div className="signal-columns">
                      <div>
                        <h3>Genres</h3>
                        <SignalBars items={profile.genres.slice(0, 6)} />
                      </div>
                      <div>
                        <h3>Eras</h3>
                        <SignalBars items={profile.decades.map((item) => ({ name: `${item.name}s`, count: item.count })).slice(0, 5)} />
                      </div>
                      <div>
                        <h3>People</h3>
                        <div className="signal-chips">
                          {profile.directors.slice(0, 6).map((item) => (
                            <span className="signal" key={item.name}>
                              {item.name}
                            </span>
                          ))}
                          {!profile.directors.length ? <span className="muted">No strong director signal yet.</span> : null}
                        </div>
                      </div>
                      <div>
                        <h3>Details &amp; moods</h3>
                        <div className="signal-chips">
                          {profile.keywords.slice(0, 10).map((item) => (
                            <span className="signal" key={item.name}>
                              {item.name}
                            </span>
                          ))}
                          {!profile.keywords.length ? <span className="muted">Keep tapping to sharpen this.</span> : null}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="muted">Taste signals are unavailable right now.</p>
                  )}
                </section>

                <section className="taste-section">
                  <div className="taste-section__head">
                    <div>
                      <p className="eyebrow">The films you love</p>
                      <h2>A good place to start</h2>
                    </div>
                    <span className="taste-section__meta">{plural(loves.length, "film")}</span>
                  </div>
                  <div className="film-grid film-grid--taste">
                    {loves.map((film, index) => (
                      <FilmCard key={film.id} film={film} priority={index < 4} />
                    ))}
                  </div>
                  {!loves.length ? (
                    <p className="muted">No loved films yet — tap a heart to give the profile some shape.</p>
                  ) : null}
                </section>

                {passes.length ? (
                  <section className="taste-section">
                    <div className="taste-section__head">
                      <div>
                        <p className="eyebrow">The other direction</p>
                        <h2>Not for me</h2>
                      </div>
                      <span className="taste-section__meta">{plural(passes.length, "film")}</span>
                    </div>
                    <div className="passed-list">
                      {passes.map((film) => (
                        <div className="passed-item" key={film.id}>
                          <span className="passed-item__title">{film.title}</span>
                          <span className="passed-item__year">{film.year}</span>
                          <button
                            type="button"
                            className="text-link"
                            onClick={() => {
                              toggleRating(film, -1);
                            }}
                          >
                            Undo
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                ) : null}
              </div>

              <aside className="taste-aside">
                <section className="aside-card account-card">
                  <p className="eyebrow">Account</p>
                  {taste.user ? (
                    <>
                      <div className="account-card__who">
                        <span className="account-card__avatar">{taste.user.email.slice(0, 1).toUpperCase()}</span>
                        <div>
                          <strong>{taste.user.email}</strong>
                          <span title={taste.syncError ?? undefined}>
                            {taste.authExpired
                              ? "Session expired — sign in again"
                              : taste.syncError
                                ? "Waiting to sync"
                                : taste.saving || taste.outbox.length
                                  ? "Saving…"
                                  : "Synced across devices"}
                          </span>
                        </div>
                      </div>
                      <div className="account-card__actions">
                        {taste.authExpired ? (
                          <button
                            type="button"
                            className="btn btn--primary btn--small"
                            onClick={() => setAccountOpen(true)}
                          >
                            Sign in again
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="btn btn--secondary btn--small"
                          onClick={() => {
                            void signOut().catch((reason: unknown) => {
                              toast(reason instanceof Error ? reason.message : "Couldn't sign out.", {
                                tone: "error",
                              });
                            });
                          }}
                        >
                          <LogOutIcon size={15} /> Sign out
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="account-card__who">
                        <span className="account-card__avatar account-card__avatar--guest">
                          <UserIcon size={19} />
                        </span>
                        <div>
                          <strong>Guest</strong>
                          <span>Saved on this device</span>
                        </div>
                      </div>
                      <button type="button" className="btn btn--primary btn--small btn--wide" onClick={() => setAccountOpen(true)}>
                        Save your taste
                      </button>
                      <p className="account-card__fine">Optional. Guest mode keeps working.</p>
                    </>
                  )}
                </section>

                <section className="aside-card">
                  <p className="eyebrow">Settings</p>
                  <label className="setting-row">
                    <span>
                      <strong>Streaming region</strong>
                      <em>Used for “where to watch”.</em>
                    </span>
                    <select value={taste.region} onChange={(event) => setRegion(event.target.value)}>
                      {REGIONS.map((code) => (
                        <option key={code} value={code}>
                          {regionName(code)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="setting-actions">
                    <button type="button" className="btn btn--secondary btn--small" onClick={downloadExport}>
                      <DownloadIcon size={15} /> Export taste
                    </button>
                    <button type="button" className="btn btn--ghost btn--small" onClick={() => void reset()}>
                      <TrashIcon size={15} /> Reset
                    </button>
                  </div>
                </section>

                <section className="aside-card aside-card--note">
                  <p className="eyebrow">A note on the model</p>
                  <p>
                    Matinee compares every film in the catalogue with the films you love, but only
                    surfaces a pick that shares a real anchor: a director, a lead or top-billed
                    actor, or specific keywords. Genres, era, and language add context; they never
                    qualify on their own. Your ratings are the only thing that shapes the result.
                  </p>
                  <Link to="/how-it-works" className="text-link">
                    How it works
                  </Link>
                </section>
              </aside>
            </div>
          </>
        )}
      </div>

      <AuthModal open={accountOpen} onClose={() => setAccountOpen(false)} />
    </div>
  );
}

function SignalBars({ items }: { items: { name: string; count: number }[] }) {
  const max = Math.max(1, ...items.map((item) => item.count));
  if (!items.length) return <p className="muted">Not enough signal yet.</p>;
  return (
    <div className="signal-bars">
      {items.map((item) => (
        <div className="signal-bar" key={item.name}>
          <span className="signal-bar__name">{item.name}</span>
          <span className="signal-bar__track">
            <span className="signal-bar__fill" style={{ width: `${Math.max(8, (item.count / max) * 100)}%` }} />
          </span>
          <span className="signal-bar__count">{item.count}</span>
        </div>
      ))}
    </div>
  );
}

function summaryLine(profile: TasteProfile | null, loves: number): string {
  if (!profile) return "Still reading the room.";
  const genres = profile.genres.slice(0, 2).map((item) => item.name.toLowerCase());
  const keyword = profile.keywords[0]?.name;
  const director = profile.directors[0]?.name;
  const era = profile.decades[0]?.name;
  const parts: string[] = [];
  if (genres.length) parts.push(genres.join(" and "));
  if (keyword) parts.push(`a soft spot for ${keyword}`);
  if (director) parts.push(`${director} films`);
  if (era) parts.push(`the ${era}s`);
  const strongest = parts.slice(0, 3);
  if (!strongest.length) return "Keep tapping hearts and the shape will emerge.";
  const list =
    strongest.length === 1
      ? strongest[0]
      : strongest.length === 2
        ? `${strongest[0]} and ${strongest[1]}`
        : `${strongest.slice(0, -1).join(", ")}, and ${strongest[strongest.length - 1]}`;
  return `Across ${plural(loves, "loved film")}, the strongest ${
    strongest.length === 1 ? "thread is" : "threads are"
  } ${list}.`;
}
