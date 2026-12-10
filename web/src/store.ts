import { useSyncExternalStore } from "react";
import { api, ApiError } from "./api";
import type { AuthResponse, Film, GuestPayload, RatingValue, ServerState, User } from "./types";
import { toast } from "./toast";

const STORAGE_KEY = "matinee.v2";
const REGIONS = ["US", "GB", "CA", "AU", "IN", "DE", "FR", "JP"];

type SyncOperation =
  | {
      id: string;
      key: string;
      kind: "rating";
      filmId: number;
      film: Film;
      value: RatingValue | null;
    }
  | {
      id: string;
      key: string;
      kind: "watchlist";
      filmId: number;
      film: Film | null;
      saved: boolean;
    }
  | { id: string; key: string; kind: "clear-ratings" };

export interface TasteSnapshot {
  ready: boolean;
  user: User | null;
  ownerId: string | null;
  authExpired: boolean;
  ratings: Record<number, RatingValue>;
  films: Record<number, Film>;
  watchlist: number[];
  region: string;
  outbox: SyncOperation[];
  saving: boolean;
  syncError: string | null;
}

interface Persisted {
  ownerId: string | null;
  user: User | null;
  ratings: Record<number, RatingValue>;
  watchlist: number[];
  films: Record<number, Film>;
  region: string;
  outbox: SyncOperation[];
}

function emptyState(): TasteSnapshot {
  return {
    ready: false,
    user: null,
    ownerId: null,
    authExpired: false,
    ratings: {},
    films: {},
    watchlist: [],
    region: "US",
    outbox: [],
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

function readOutbox(value: unknown): SyncOperation[] {
  if (!Array.isArray(value)) return [];
  const operations: SyncOperation[] = [];
  for (const entry of value.slice(0, 1000)) {
    if (!entry || typeof entry !== "object") continue;
    const operation = entry as Partial<SyncOperation> & Record<string, unknown>;
    if (typeof operation.id !== "string" || typeof operation.key !== "string") continue;
    if (operation.kind === "clear-ratings") {
      operations.push({ id: operation.id, key: operation.key, kind: "clear-ratings" });
      continue;
    }
    if (operation.kind === "rating") {
      const film = isFilm(operation.film) ? sanitizeFilm(operation.film) : null;
      const value = operation.value;
      if (!film || film.id !== operation.filmId || (value !== 1 && value !== -1 && value !== null)) {
        continue;
      }
      operations.push({
        id: operation.id,
        key: operation.key,
        kind: "rating",
        filmId: film.id,
        film,
        value,
      });
      continue;
    }
    if (operation.kind === "watchlist") {
      const film = isFilm(operation.film) ? sanitizeFilm(operation.film) : null;
      if (!Number.isInteger(operation.filmId) || typeof operation.saved !== "boolean") continue;
      if (operation.saved && (!film || film.id !== operation.filmId)) continue;
      operations.push({
        id: operation.id,
        key: operation.key,
        kind: "watchlist",
        filmId: operation.filmId as number,
        film,
        saved: operation.saved,
      });
    }
  }
  return operations;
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

    const ownerId = typeof parsed.ownerId === "string" ? parsed.ownerId : null;
    const cachedUser = parsed.user as Partial<User> | null | undefined;
    const user =
      cachedUser &&
      typeof cachedUser.id === "string" &&
      typeof cachedUser.email === "string" &&
      cachedUser.id === ownerId
        ? { id: cachedUser.id, email: cachedUser.email }
        : null;

    return {
      ...emptyState(),
      ownerId,
      user,
      ratings,
      watchlist,
      films,
      region: typeof parsed.region === "string" && REGIONS.includes(parsed.region) ? parsed.region : "US",
      outbox: readOutbox(parsed.outbox),
    };
  } catch {
    return emptyState();
  }
}

function persist(state: TasteSnapshot) {
  try {
    const payload: Persisted = {
      ownerId: state.ownerId,
      user: state.user,
      ratings: state.ratings,
      watchlist: state.watchlist,
      films: state.films,
      region: state.region,
      outbox: state.outbox,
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
    const incoming = readState();
    if (incoming.ownerId && incoming.ownerId === state.ownerId) {
      // Keep this tab's live account context while taking the other tab's taste changes.
      state = {
        ...incoming,
        ready: state.ready,
        user: state.user,
        authExpired: state.authExpired,
        saving: state.saving,
        syncError: state.syncError,
      };
    } else if (!incoming.ownerId) {
      state = { ...incoming, ready: true };
    } else {
      // Another account signed in in another tab. Drop the previous account's cached
      // taste immediately and reload from the server; the session cookie is shared.
      cancelHydration();
      commit({ ...emptyState(), ready: true, region: state.region }, false);
      void hydrate();
      return;
    }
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
  // Only genuinely guest-owned data may be merged into an account. This prevents a
  // cached account from being imported into a different account on a shared browser.
  if (current.ownerId) return { ratings: [], watchlist: [] };
  return {
    ratings: ratedFilms(current).map((film) => ({
      film,
      value: current.ratings[film.id],
    })),
    watchlist: watchlistFilms(current),
  };
}

function newOperationId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function queueOperation(outbox: SyncOperation[], operation: SyncOperation): SyncOperation[] {
  // Coalesce unsent changes for the same film, but never replace the operation that is
  // currently in flight. Sequential sends are what preserve the user's final intent.
  const kept = outbox.filter((entry) => entry.key !== operation.key || entry.id === activeId);
  return [...kept, operation];
}

function applyOperation(snapshot: TasteSnapshot, operation: SyncOperation): TasteSnapshot {
  if (operation.kind === "clear-ratings") {
    return { ...snapshot, ratings: {} };
  }
  if (operation.kind === "rating") {
    const ratings = { ...snapshot.ratings };
    if (operation.value === null) delete ratings[operation.filmId];
    else ratings[operation.filmId] = operation.value;
    return { ...snapshot, ratings, films: { ...snapshot.films, [operation.filmId]: operation.film } };
  }
  const films = operation.film
    ? { ...snapshot.films, [operation.filmId]: operation.film }
    : snapshot.films;
  const watchlist = operation.saved
    ? snapshot.watchlist.includes(operation.filmId)
      ? snapshot.watchlist
      : [operation.filmId, ...snapshot.watchlist]
    : snapshot.watchlist.filter((id) => id !== operation.filmId);
  return { ...snapshot, films, watchlist };
}

async function sendOperation(operation: SyncOperation): Promise<void> {
  if (operation.kind === "clear-ratings") {
    await api.clearRatings();
    return;
  }
  if (operation.kind === "rating") {
    if (operation.value === null) await api.deleteRating(operation.filmId);
    else await api.putRating(operation.film, operation.value);
    return;
  }
  if (operation.saved) {
    if (operation.film) await api.putWatchlist(operation.film);
  } else {
    await api.deleteWatchlist(operation.filmId);
  }
}

function syncFailureMessage(reason: unknown): string {
  if (reason instanceof ApiError && reason.status === 401) {
    return "Sign in again to sync your changes.";
  }
  return "Couldn't sync your account. Retrying…";
}

let flushing = false;
let activeId: string | null = null;
let retryDelay = 1000;
let retryTimer: number | null = null;
let failureNotified = false;

function scheduleRetry() {
  if (typeof window === "undefined" || retryTimer !== null) return;
  const delay = retryDelay;
  retryDelay = Math.min(retryDelay * 2, 30_000);
  retryTimer = window.setTimeout(() => {
    retryTimer = null;
    void flushOutbox();
  }, delay);
}

export async function flushOutbox(): Promise<void> {
  if (flushing || !state.user || state.authExpired || !state.outbox.length) return;
  const owner = state.user.id;
  flushing = true;
  commit({ ...state, saving: true, syncError: null }, false);
  try {
    while (state.user?.id === owner && !state.authExpired && state.outbox.length) {
      const operation = state.outbox[0];
      activeId = operation.id;
      await sendOperation(operation);
      if (state.user?.id !== owner) return;
      const remaining = state.outbox.filter((entry) => entry.id !== operation.id);
      commit(
        {
          ...state,
          outbox: remaining,
          saving: remaining.length > 0,
          syncError: null,
        },
        true,
      );
      retryDelay = 1000;
      failureNotified = false;
    }
  } catch (reason) {
    if (state.user?.id === owner) {
      const message = syncFailureMessage(reason);
      const expired = reason instanceof ApiError && reason.status === 401;
      commit(
        {
          ...state,
          saving: false,
          syncError: message,
          authExpired: expired || state.authExpired,
        },
        true,
      );
      if (!failureNotified) {
        toast(
          expired
            ? "Session expired. Sign in again to sync your changes."
            : "Saved on this device — account sync is offline.",
          { tone: "error" },
        );
        failureNotified = true;
      }
      // A missing session cannot be fixed by retrying. The changes stay queued with
      // their owner until the same account signs in again.
      if (!expired) scheduleRetry();
    }
    return;
  } finally {
    activeId = null;
    flushing = false;
  }
  if (state.user?.id === owner && !state.authExpired) {
    commit({ ...state, saving: false, syncError: null }, false);
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    retryDelay = 1000;
    // Re-verify a cached account before replaying changes queued while offline.
    if (state.ownerId) void hydrate();
    void flushOutbox();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void flushOutbox();
  });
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
    ownerId: server.user?.id ?? null,
    ratings,
    films,
    watchlist,
    region: state.region,
  };
}

let hydration: Promise<void> | null = null;
let hydrationToken = 0;
let hydrationController: AbortController | null = null;

/**
 * Invalidate an in-flight /me response. Sign-in, sign-out, account deletion, and a
 * cross-tab account switch must never be overwritten by a request that started earlier.
 */
function cancelHydration() {
  hydrationToken += 1;
  hydrationController?.abort();
  hydrationController = null;
  hydration = null;
}

function expiredState(): TasteSnapshot {
  return {
    ...state,
    ready: true,
    authExpired: true,
    saving: false,
    syncError: "Session expired. Sign in again to sync your changes.",
  };
}

export function hydrate(): Promise<void> {
  if (hydration) return hydration;
  const token = ++hydrationToken;
  const controller = new AbortController();
  hydrationController = controller;
  hydration = (async () => {
    try {
      const server = await api.me(controller.signal);
      if (token !== hydrationToken) return;
      if (server.user) {
        const pending = server.user.id === state.ownerId ? state.outbox : [];
        let merged = fromServer(server);
        for (const operation of pending) merged = applyOperation(merged, operation);
        commit(
          {
            ...merged,
            outbox: pending,
            saving: pending.length > 0,
            syncError: null,
          },
          true,
        );
        if (pending.length) void flushOutbox();
      } else if (state.ownerId) {
        if (state.outbox.length) {
          // The session expired but this device still holds changes that were never
          // sent. Keep them and ask the same account to sign in again.
          commit(expiredState(), true);
        } else {
          // The session ended, so cached account taste must not silently become guest taste.
          commit({ ...emptyState(), ready: true, region: state.region }, true);
        }
      } else {
        commit({ ...state, ready: true, authExpired: false }, false);
      }
    } catch (error) {
      if (token !== hydrationToken) return;
      if (error instanceof ApiError && error.status === 401) {
        if (state.ownerId && state.outbox.length) commit(expiredState(), true);
        else if (state.ownerId) commit({ ...emptyState(), ready: true, region: state.region }, true);
        else commit({ ...state, ready: true }, false);
      } else {
        // A network failure should not block guest use. A cached account stays
        // account-owned, so edits are still queued for the next successful sync.
        commit(
          {
            ...state,
            ready: true,
            syncError: state.ownerId
              ? "Couldn't verify your account. Changes stay queued until you reconnect."
              : null,
          },
          false,
        );
      }
    } finally {
      if (token === hydrationToken) {
        hydration = null;
        hydrationController = null;
      }
    }
  })();
  return hydration;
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

  let outbox = state.outbox;
  const accountOwned = Boolean(state.user || state.ownerId);
  if (accountOwned) {
    const operation: SyncOperation = {
      id: newOperationId(),
      key: `rating:${film.id}`,
      kind: "rating",
      filmId: film.id,
      film: clean,
      value: next,
    };
    outbox = queueOperation(outbox, operation);
  }
  commit({ ...state, ratings, films, outbox, syncError: accountOwned ? null : state.syncError });
  if (state.user) void flushOutbox();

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

  let outbox = state.outbox;
  const accountOwned = Boolean(state.user || state.ownerId);
  if (accountOwned) {
    const operation: SyncOperation = {
      id: newOperationId(),
      key: `watchlist:${film.id}`,
      kind: "watchlist",
      filmId: film.id,
      film: exists ? null : clean,
      saved: !exists,
    };
    outbox = queueOperation(outbox, operation);
  }
  commit({ ...state, watchlist, films, outbox, syncError: accountOwned ? null : state.syncError });
  if (state.user) void flushOutbox();

  toast(exists ? `Removed ${clean.title} from your watchlist.` : `Saved ${clean.title} to your watchlist.`);
}

export function setRegion(region: string) {
  if (!REGIONS.includes(region)) return;
  commit({ ...state, region });
}

export async function clearRatings() {
  let outbox = state.outbox;
  if (state.user || state.ownerId) {
    // A pending reset supersedes any queued rating writes; an in-flight write may finish
    // first, but the reset queued behind it still leaves the account empty.
    outbox = outbox.filter((entry) => entry.kind !== "rating" || entry.id === activeId);
    const operation: SyncOperation = {
      id: newOperationId(),
      key: "clear-ratings",
      kind: "clear-ratings",
    };
    outbox = queueOperation(outbox, operation);
  }
  commit({ ...state, ratings: {}, outbox, syncError: null });
  if (state.user) {
    void flushOutbox();
    toast("Your taste is cleared. Syncing your account.");
  } else {
    toast("Your taste profile is reset.");
  }
}

export function exportData() {
  return {
    format: "matinee",
    version: 2,
    exportedAt: new Date().toISOString(),
    account: state.user ? { email: state.user.email } : null,
    region: state.region,
    ratings: ratedFilms().map((film) => ({ value: state.ratings[film.id], film })),
    watchlist: watchlistFilms(),
  };
}

export function downloadExport() {
  const blob = new Blob([JSON.stringify(exportData(), null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "matinee-taste.json";
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function withPending(server: AuthResponse, pending: SyncOperation[]): TasteSnapshot {
  let next = fromServer(server);
  for (const operation of pending) next = applyOperation(next, operation);
  return { ...next, outbox: pending, saving: pending.length > 0 };
}

function resetSyncBackoff() {
  retryDelay = 1000;
  failureNotified = false;
  if (retryTimer !== null) {
    window.clearTimeout(retryTimer);
    retryTimer = null;
  }
}

export async function signIn(email: string, password: string) {
  const previousOwner = state.ownerId;
  const pending = state.outbox;
  const result = await api.login(email, password, guestPayload());
  cancelHydration();
  const replay = result.user && result.user.id === previousOwner ? pending : [];
  commit({ ...withPending(result, replay), region: state.region });
  resetSyncBackoff();
  if (replay.length) void flushOutbox();
  toast("Signed in. Your taste is synced.");
}

export async function signUp(email: string, password: string) {
  const result = await api.signup(email, password, guestPayload());
  cancelHydration();
  // A new account never inherits another account's unsent changes.
  commit({ ...withPending(result, []), region: state.region });
  resetSyncBackoff();
  toast("Account created. Your taste is synced.");
}

export async function signOut() {
  try {
    await api.logout();
  } catch (error) {
    // A dead session is already signed out; anything else means the cookie may
    // still be valid, so keep the account on screen and let the caller retry.
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
  }
  cancelHydration();
  // Account taste must not remain on a shared device or be imported into the next account.
  commit({ ...emptyState(), ready: true, region: state.region });
  resetSyncBackoff();
  toast("Signed out. This browser is back to a clean guest profile.");
}

export async function deleteAccount(password: string) {
  await api.deleteAccount(password);
  cancelHydration();
  commit({ ...emptyState(), ready: true, region: state.region });
  resetSyncBackoff();
  toast("Your account and all of its data have been deleted.");
}

export { REGIONS };
