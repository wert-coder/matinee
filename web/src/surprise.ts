import type { RatingValue } from "./types";

const POOL_KEY = "matinee.surprise.pool";
const SEEN_KEY = "matinee.surprise.seen";
const SEEN_LIMIT = 24;

/**
 * Surprise should only offer something the viewer has not already judged or
 * saved. Filtering here keeps every entry point on the same rule.
 */
export function eligibleSurprises<T extends { id: number }>(
  pool: T[],
  ratings: Record<number, RatingValue>,
  watchlist: number[],
  currentId?: number,
): T[] {
  const saved = new Set(watchlist);
  return pool.filter(
    (item) =>
      item.id !== currentId &&
      ratings[item.id] === undefined &&
      !saved.has(item.id),
  );
}

function readIds(key: string): number[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((value): value is number => Number.isInteger(value))
      : [];
  } catch {
    // Storage can be unavailable in private modes; surprise still works per click.
    return [];
  }
}

function writeIds(key: string, ids: number[]): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // Ignore storage failures and keep the flow usable.
  }
}

/**
 * Keep the pool that produced a surprise so the film page can continue the
 * same filtered/personalized run instead of falling back to the whole catalogue.
 */
export function rememberSurprisePool(ids: number[]): void {
  const unique = [...new Set(ids.filter((id) => Number.isInteger(id)))];
  writeIds(POOL_KEY, unique);
}

export function readSurprisePool(): number[] {
  return readIds(POOL_KEY);
}

/**
 * Pick a random film, avoiding the current page and anything already shown in
 * this tab. If the pool is exhausted, it allows a repeat rather than dead-ending.
 */
export function pickSurprise<T extends { id: number }>(
  pool: T[],
  currentId?: number,
): T | null {
  const unique = new Map<number, T>();
  for (const item of pool) {
    if (!unique.has(item.id)) unique.set(item.id, item);
  }

  const available = [...unique.values()].filter((item) => item.id !== currentId);
  if (!available.length) return null;

  const seen = new Set(readIds(SEEN_KEY));
  const unseen = available.filter((item) => !seen.has(item.id));
  const candidates = unseen.length ? unseen : available;
  const picked = candidates[Math.floor(Math.random() * candidates.length)];
  if (!picked) return null;

  const recent = readIds(SEEN_KEY).filter((id) => id !== picked.id);
  writeIds(SEEN_KEY, [picked.id, ...recent].slice(0, SEEN_LIMIT));
  return picked;
}
