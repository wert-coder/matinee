import type { Film, WatchEntry } from "./types";

const REGION_KEYS = new Set(["US", "GB", "CA", "AU", "IN", "DE", "FR", "JP"]);
const MAX_TEXT = 4_000;

function text(value: unknown, limit = 400): string {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

function nullableText(value: unknown, limit = 400): string | null {
  const clean = text(value, limit);
  return clean || null;
}

function number(value: unknown, fallback = 0): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function bounded(value: unknown, min: number, max: number, fallback: number): number {
  return Math.min(max, Math.max(min, number(value, fallback)));
}

function stringList(value: unknown, limit: number, itemLimit = 200): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const list: string[] = [];
  for (const entry of value.slice(0, limit)) {
    const clean = text(entry, itemLimit);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    list.push(clean);
  }
  return list;
}

function providerIds(value: unknown): number[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const ids = [
    ...new Set(
      value
        .map((entry) => Number(entry))
        .filter((entry) => Number.isInteger(entry) && entry > 0 && entry < 100_000),
    ),
  ].slice(0, 32);
  return ids.length ? ids : undefined;
}

function watchMap(value: unknown): Record<string, WatchEntry> {
  if (!value || typeof value !== "object") return {};
  const watch: Record<string, WatchEntry> = {};
  for (const [region, entry] of Object.entries(value as Record<string, unknown>)) {
    if (!REGION_KEYS.has(region) || !entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const out: WatchEntry = {};
    const flatrate = providerIds(record.f);
    const rent = providerIds(record.r);
    const buy = providerIds(record.b);
    if (flatrate) out.f = flatrate;
    if (rent) out.r = rent;
    if (buy) out.b = buy;
    if (out.f || out.r || out.b) watch[region] = out;
  }
  return watch;
}

/** Validate anything arriving from a client or JSON store before it enters the engine. */
export function parseFilm(value: unknown): Film | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const id = Number(record.id);
  const title = text(record.title, 300);
  if (!Number.isInteger(id) || id <= 0 || !title) return null;

  const yearValue = Number(record.year);
  const year =
    Number.isInteger(yearValue) && yearValue >= 1870 && yearValue <= 2100 ? yearValue : null;
  const releaseDate = text(record.releaseDate, 10);
  const language = text(record.language, 8) || "en";

  return {
    id,
    title,
    year,
    releaseDate: /^\d{4}-\d{2}-\d{2}$/.test(releaseDate) ? releaseDate : "",
    runtime: Math.round(bounded(record.runtime, 0, 1_200, 0)),
    overview: text(record.overview, MAX_TEXT),
    tagline: text(record.tagline, 600),
    genres: stringList(record.genres, 12, 80),
    keywords: stringList(record.keywords, 40, 120),
    director: nullableText(record.director, 160),
    cast: stringList(record.cast, 16, 160),
    language,
    voteAverage: bounded(record.voteAverage, 0, 10, 0),
    voteCount: Math.round(bounded(record.voteCount, 0, 10_000_000, 0)),
    popularity: bounded(record.popularity, 0, 1_000_000, 0),
    posterPath: nullableText(record.posterPath, 200),
    backdropPath: nullableText(record.backdropPath, 200),
    trailerKey: nullableText(record.trailerKey, 40),
    watch: watchMap(record.watch),
  };
}

export function parseFilmList(value: unknown, limit = 500): Film[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<number>();
  const films: Film[] = [];
  for (const entry of value.slice(0, limit)) {
    const film = parseFilm(entry);
    if (!film || seen.has(film.id)) continue;
    seen.add(film.id);
    films.push(film);
  }
  return films;
}

export function parseIdList(value: unknown, limit = 500): number[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<number>();
  const ids: number[] = [];
  for (const entry of value.slice(0, limit)) {
    const id = Number(entry);
    if (!Number.isInteger(id) || id <= 0 || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}
