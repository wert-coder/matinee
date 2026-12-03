import { useSyncExternalStore } from "react";
import { api, ApiError } from "./api";
import type { Film, GuestPayload, RatingValue, ServerState, User } from "./types";
import { toast } from "./toast";

const STORAGE_KEY = "matinee.v2";
const REGIONS = ["US", "GB", "CA", "AU", "IN", "DE", "FR", "JP"];

export interface TasteSnapshot {
  ready: boolean;
  user: User | null;
  ratings: Record<number, RatingValue>;
  films: Record<number, Film>;
  watchlist: number[];
  region: string;
  saving: boolean;
  syncError: string | null;
}

interface Persisted {
  ratings: Record<number, RatingValue>;
  watchlist: number[];
  films: Record<number, Film>;
  region: string;
}

function emptyState(): TasteSnapshot {
  return {
    ready: false,
    user: null,
    ratings: {},
    films: {},
    watchlist: [],
    region: "US",
    saving: false,
    syncError: null,
  };
}

function isFilm(value: unknown): value is Film {
  if (!value || typeof value !== "object") return false;
  const film = value as Partial<Film>;
  return (
    Number.isInteger(film.id) &&
    typeof film.title === "string" &&
    Array.isArray(film.genres) &&
    Array.isArray(film.keywords) &&
    Array.isArray(film.cast)
  );
}

function sanitizeFilm(film: Film): Film {
  return {
    ...film,
    year: typeof film.year === "number" ? film.year : null,
    releaseDate: typeof film.releaseDate === "string" ? film.releaseDate : "",
    runtime: Number(film.runtime) || 0,
    overview: typeof film.overview === "string" ? film.overview : "",
    tagline: typeof film.tagline === "string" ? film.tagline : "",
    genres: film.genres.filter((item): item is string => typeof item === "string"),
    keywords: film.keywords.filter((item): item is string => typeof item === "string"),
    director: typeof film.director === "string" ? film.director : null,
    cast: film.cast.filter((item): item is string => typeof item === "string"),
    language: typeof film.language === "string" ? film.language : "en",
    voteAverage: Number(film.voteAverage) || 0,
    voteCount: Number(film.voteCount) || 0,
    popularity: Number(film.popularity) || 0,
    posterPath: typeof film.posterPath === "string" ? film.posterPath : null,
    backdropPath: typeof film.backdropPath === "string" ? film.backdropPath : null,
    trailerKey: typeof film.trailerKey === "string" ? film.trailerKey : null,
    watch: film.watch && typeof film.watch === "object" ? film.watch : {},
  };
}

function readState(): TasteSnapshot {
  if (typeof window === "undefined") return emptyState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as Partial<Persisted>;
    const films: Record<number, Film> = {};
    if (parsed.films && typeof parsed.films === "object") {
      for (const value of Object.values(parsed.films)) {
        if (isFilm(value)) films[value.id] = sanitizeFilm(value);
      }
    }

    const ratings: Record<number, RatingValue> = {};
    if (parsed.ratings && typeof parsed.ratings === "object") {
      for (const [key, value] of Object.entries(parsed.ratings)) {
        const id = Number(key);
        if (films[id] && (value === 1 || value === -1)) ratings[id] = value;
      }
    }

    const watchlist: number[] = [];
    if (Array.isArray(parsed.watchlist)) {
      for (const value of parsed.watchlist) {
        if (typeof value === "number" && films[value] && !watchlist.includes(value)) {
          watchlist.push(value);
        }
      }
    }

    return {
      ...emptyState(),
      ratings,
      watchlist,
      films,
      region: typeof parsed.region === "string" && REGIONS.includes(parsed.region) ? parsed.region : "US",
    };
  } catch {
    return emptyState();
  }
}

function persist(state: TasteSnapshot) {
  try {
    const payload: Persisted = {
      ratings: state.ratings,
      watchlist: state.watchlist,
      films: state.films,
      region: state.region,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Storage can be full or disabled. Keep the in-memory session working.
  }
}

let state = readState();
let snapshot: TasteSnapshot = state;
const listeners = new Set<() => void>();

function commit(next: TasteSnapshot, save = true) {
  state = next;
  snapshot = next;
  if (save) persist(next);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return snapshot;
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    state = readState();
    snapshot = state;
    for (const listener of listeners) listener();
  });
}

export function useTaste(): TasteSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function likedFilms(current: TasteSnapshot = state): Film[] {
  return Object.entries(current.ratings)
    .filter(([, value]) => value === 1)
    .map(([id]) => current.films[Number(id)])
    .filter((film): film is Film => Boolean(film));
}

export function passedFilms(current: TasteSnapshot = state): Film[] {
  return Object.entries(current.ratings)
    .filter(([, value]) => value === -1)
    .map(([id]) => current.films[Number(id)])
    .filter((film): film is Film => Boolean(film));
}

export function ratedFilms(current: TasteSnapshot = state): Film[] {
  return Object.entries(current.ratings)
    .map(([id]) => current.films[Number(id)])
    .filter((film): film is Film => Boolean(film));
}

export function watchlistFilms(current: TasteSnapshot = state): Film[] {
  return current.watchlist
    .map((id) => current.films[id])
    .filter((film): film is Film => Boolean(film));
}

export function ratingCount(current: TasteSnapshot = state): number {
  return Object.keys(current.ratings).length;
}

function guestPayload(current: TasteSnapshot = state): GuestPayload {
  return {
    ratings: ratedFilms(current).map((film) => ({
      film,
      value: current.ratings[film.id],
    })),
    watchlist: watchlistFilms(current),
  };
}

function fromServer(server: ServerState): TasteSnapshot {
  const films: Record<number, Film> = {};
  const ratings: Record<number, RatingValue> = {};
  for (const rating of server.ratings) {
    if (!rating || !isFilm(rating.film)) continue;
    const film = sanitizeFilm(rating.film);
    films[film.id] = film;
    if (rating.value === 1 || rating.value === -1) ratings[film.id] = rating.value;
  }
  const watchlist: number[] = [];
  for (const entry of server.watchlist) {
    if (!entry || !isFilm(entry)) continue;
    const film = sanitizeFilm(entry);
    films[film.id] = film;
    if (!watchlist.includes(film.id)) watchlist.push(film.id);
  }
  return {
    ...emptyState(),
    ready: true,
    user: server.user,
    ratings,
    films,
    watchlist,
    region: state.region,
  };
}

let hydration: Promise<void> | null = null;

export function hydrate(): Promise<void> {
  if (hydration) return hydration;
  hydration = (async () => {
    try {
      const server = await api.me();
      if (server.user) commit(fromServer(server), true);
      else commit({ ...state, ready: true }, false);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) {
        // A network failure should not block guest use.
        commit({ ...state, ready: true, syncError: null }, false);
      } else {
        commit({ ...state, ready: true }, false);
      }
    }
  })();
  return hydration;
}

async function syncRating(film: Film, value: RatingValue | null) {
  if (!state.user) return;
  commit({ ...state, saving: true, syncError: null }, false);
  try {
    if (value === null) await api.deleteRating(film.id);
    else await api.putRating(film, value);
    commit({ ...state, saving: false }, false);
  } catch {
    commit({ ...state, saving: false, syncError: "Couldn't reach your account. Changes are safe on this device." }, false);
    toast("Saved on this device — account sync is offline.", { tone: "error" });
  }
}

export function toggleRating(film: Film, value: RatingValue) {
  const clean = sanitizeFilm(film);
  const previous = state.ratings[film.id];
  const ratings = { ...state.ratings };
  const films = { ...state.films, [film.id]: clean };
  let next: RatingValue | null = value;

  if (previous === value) {
    delete ratings[film.id];
    next = null;
  } else {
    ratings[film.id] = value;
  }

  commit({ ...state, ratings, films });
  void syncRating(clean, next);

  if (next === null) {
    toast(`Removed ${clean.title} from your taste.`);
  } else if (next === 1) {
    toast(`Loved ${clean.title}. Your picks are updating.`);
  } else {
    toast(`Got it — fewer films like ${clean.title}.`);
  }
}

export function toggleWatchlist(film: Film) {
  const clean = sanitizeFilm(film);
  const exists = state.watchlist.includes(film.id);
  const watchlist = exists
    ? state.watchlist.filter((id) => id !== film.id)
    : [film.id, ...state.watchlist];
  const films = { ...state.films, [film.id]: clean };
  commit({ ...state, watchlist, films });

  if (state.user) {
    void (exists ? api.deleteWatchlist(film.id) : api.putWatchlist(clean)).catch(() => {
      toast("Saved on this device — account sync is offline.", { tone: "error" });
    });
  }

  toast(exists ? `Removed ${clean.title} from your watchlist.` : `Saved ${clean.title} to your watchlist.`);
}

export function setRegion(region: string) {
  if (!REGIONS.includes(region)) return;
  commit({ ...state, region });
}

export async function clearRatings() {
  const previous = state.ratings;
  commit({ ...state, ratings: {}, syncError: null });
  if (state.user) {
    try {
      await api.clearRatings();
      toast("Your taste profile is reset.");
    } catch {
      commit({ ...state, ratings: previous, syncError: "Couldn't reset your account taste." }, false);
      toast("Couldn't reset your taste. Try again.", { tone: "error" });
    }
  } else {
    toast("Your taste profile is reset.");
  }
}

export function exportData() {
  return {
    format: "matinee",
    version: 2,
    exportedAt: new Date().toISOString(),
    region: state.region,
    ratings: ratedFilms().map((film) => ({ value: state.ratings[film.id], film })),
    watchlist: watchlistFilms(),
  };
}

export async function signIn(email: string, password: string) {
  const result = await api.login(email, password, guestPayload());
  commit({ ...fromServer(result), region: state.region });
  toast("Signed in. Your taste is synced.");
}

export async function signUp(email: string, password: string) {
  const result = await api.signup(email, password, guestPayload());
  commit({ ...fromServer(result), region: state.region });
  toast("Account created. Your taste is synced.");
}

export async function signOut() {
  try {
    await api.logout();
  } catch {
    // Clearing the local session is still the right outcome.
  }
  commit({ ...state, user: null });
  toast("Signed out. You're browsing as a guest.");
}

export { REGIONS };
