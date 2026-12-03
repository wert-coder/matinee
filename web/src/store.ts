import { useSyncExternalStore } from "react";
import type { RatingEntry } from "./types";

const STORAGE_KEY = "matinee.v1";
const TASTE_THRESHOLD = 5;

export interface MatineeState {
  ratings: Record<number, number>;
  watchlist: number[];
}

function emptyState(): MatineeState {
  return { ratings: {}, watchlist: [] };
}

function cleanState(raw: unknown): MatineeState {
  if (!raw || typeof raw !== "object") return emptyState();
  const record = raw as Record<string, unknown>;
  const ratings: Record<number, number> = {};

  if (record.ratings && typeof record.ratings === "object" && !Array.isArray(record.ratings)) {
    for (const [key, value] of Object.entries(record.ratings as Record<string, unknown>)) {
      const id = Number(key);
      const rating = Number(value);
      if (Number.isInteger(id) && id > 0 && Number.isFinite(rating) && rating >= 0.5 && rating <= 5) {
        ratings[id] = rating;
      }
    }
  }

  const watchlist: number[] = [];
  if (Array.isArray(record.watchlist)) {
    for (const value of record.watchlist) {
      const id = Number(value);
      if (Number.isInteger(id) && id > 0 && !watchlist.includes(id)) watchlist.push(id);
    }
  }

  return { ratings, watchlist };
}

function readState(): MatineeState {
  if (typeof window === "undefined") return emptyState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    return cleanState(JSON.parse(raw));
  } catch {
    return emptyState();
  }
}

let state = readState();
let snapshot: MatineeState = state;
const listeners = new Set<() => void>();

function commit(next: MatineeState) {
  state = next;
  snapshot = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // storage can be full or disabled; keep the in-memory session working
  }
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

export function useMatinee(): MatineeState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function setRating(id: number, rating: number) {
  const ratings = { ...state.ratings };
  if (rating <= 0) {
    delete ratings[id];
  } else {
    ratings[id] = Math.min(5, Math.max(0.5, rating));
  }
  commit({ ...state, ratings });
}

export function toggleWatchlist(id: number) {
  const exists = state.watchlist.includes(id);
  const watchlist = exists
    ? state.watchlist.filter((entry) => entry !== id)
    : [id, ...state.watchlist];
  commit({ ...state, watchlist });
}

export function clearAll() {
  commit(emptyState());
}

export function ratingEntries(current: MatineeState): RatingEntry[] {
  return Object.entries(current.ratings)
    .map(([id, rating]) => ({ id: Number(id), rating }))
    .sort((a, b) => a.id - b.id);
}

export function ratingCount(current: MatineeState): number {
  return Object.keys(current.ratings).length;
}

export function hasTasteProfile(current: MatineeState): boolean {
  return ratingCount(current) >= TASTE_THRESHOLD;
}

export function exportPayload(current: MatineeState) {
  return {
    format: "matinee",
    version: 1,
    exportedAt: new Date().toISOString(),
    ratings: current.ratings,
    watchlist: current.watchlist,
  };
}

export { TASTE_THRESHOLD };
