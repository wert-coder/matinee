import type { Film } from "./types";

// Artwork is served through the Worker, so the page itself makes no
// third-party image requests. The proxy validates this path again.
export const IMAGE_BASE = "/api/img";

export function image(path: string | null | undefined, size: string): string | null {
  if (!path || !/^\/[A-Za-z0-9._-]+$/.test(path)) return null;
  return `${IMAGE_BASE}/${size}${path}`;
}

export function poster(film: Pick<Film, "posterPath">, size: "w185" | "w342" | "w500" = "w342"): string | null {
  return image(film.posterPath, size);
}

export function backdrop(film: Pick<Film, "backdropPath">, size: "w780" | "w1280" | "original" = "w1280"): string | null {
  return image(film.backdropPath, size);
}

/**
 * Fold case, diacritics, and punctuation so "amelie" matches "Amélie" and
 * "wicked for good" matches "Wicked: For Good", the same way the server-side
 * search does.
 */
export function normalise(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")
    .trim();
}

export function compact(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(value);
}

export function runtime(minutes: number): string {
  if (!minutes) return "";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest}m`;
  return `${hours}h ${rest ? `${rest}m` : ""}`.trim();
}

export function year(film: Pick<Film, "year" | "releaseDate">): string {
  if (film.year) return String(film.year);
  return film.releaseDate?.slice(0, 4) || "";
}

export function initials(title: string): string {
  return title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

export function genreLine(film: Pick<Film, "genres">, limit = 2): string {
  return film.genres.slice(0, limit).join(" · ");
}

export function releasedWithinDays(film: Pick<Film, "releaseDate">, days: number): boolean {
  if (!film.releaseDate) return false;
  const time = new Date(`${film.releaseDate}T00:00:00Z`).getTime();
  if (Number.isNaN(time)) return false;
  return Date.now() - time <= days * 86_400_000;
}

export function pct(value: number): string {
  return `${Math.round(value * 100)}%`;
}

export function plural(value: number, singular: string, pluralWord = `${singular}s`): string {
  return `${value} ${value === 1 ? singular : pluralWord}`;
}

export function regionName(code: string): string {
  const names: Record<string, string> = {
    US: "United States",
    GB: "United Kingdom",
    CA: "Canada",
    AU: "Australia",
    IN: "India",
    DE: "Germany",
    FR: "France",
    JP: "Japan",
  };
  return names[code] ?? code;
}

export function providerWatchUrl(id: number, region: string): string {
  return `https://www.themoviedb.org/movie/${id}/watch?locale=${region}`;
}
