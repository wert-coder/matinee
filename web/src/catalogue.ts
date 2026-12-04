import { useEffect, useMemo, useState } from "react";
import { api } from "./api";
import type { Catalogue, Film } from "./types";

let cached: Catalogue | null = null;
let pending: Promise<Catalogue> | null = null;

export function loadCatalogue(): Promise<Catalogue> {
  if (cached) return Promise.resolve(cached);
  if (!pending) {
    pending = api.catalogue()
      .then((data) => {
        cached = data;
        return data;
      })
      .catch((reason: unknown) => {
        // A failed request must not poison every later attempt for the life of the tab.
        pending = null;
        throw reason;
      });
  }
  return pending;
}

export function useCatalogue() {
  const [catalogue, setCatalogue] = useState<Catalogue | null>(cached);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (cached) {
      setCatalogue(cached);
      return;
    }
    let alive = true;
    setError(null);
    loadCatalogue()
      .then((data) => {
        if (alive) setCatalogue(data);
      })
      .catch((reason: unknown) => {
        if (alive) setError(reason instanceof Error ? reason.message : "Couldn't load the catalogue.");
      });
    return () => {
      alive = false;
    };
  }, [attempt]);

  const byId = useMemo(() => {
    const map = new Map<number, Film>();
    for (const film of catalogue?.films ?? []) map.set(film.id, film);
    return map;
  }, [catalogue]);

  return { catalogue, byId, error, retry: () => setAttempt((value) => value + 1) };
}

export function starterFilms(catalogue: Catalogue, count = 12): Film[] {
  const candidates = [...catalogue.films]
    .filter((film) => film.voteCount >= 250 && film.voteAverage >= 6.4)
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, 260);
  const picked: Film[] = [];
  const genres = new Set<string>();
  const ids = new Set<number>();

  for (const film of candidates) {
    const primary = film.genres[0];
    if (primary && !genres.has(primary)) {
      picked.push(film);
      genres.add(primary);
      ids.add(film.id);
    }
    if (picked.length >= count) break;
  }

  if (picked.length < count) {
    for (const film of candidates) {
      if (ids.has(film.id)) continue;
      picked.push(film);
      ids.add(film.id);
      if (picked.length >= count) break;
    }
  }

  return picked;
}

export function catalogueGenres(catalogue: Catalogue): string[] {
  const counts = new Map<string, number>();
  for (const film of catalogue.films) {
    for (const genre of film.genres) counts.set(genre, (counts.get(genre) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([genre]) => genre);
}

export function catalogueDecades(catalogue: Catalogue): number[] {
  const decades = new Set<number>();
  for (const film of catalogue.films) {
    if (film.year) decades.add(Math.floor(film.year / 10) * 10);
  }
  return [...decades].sort((a, b) => b - a);
}

export function streamingProviders(catalogue: Catalogue, region: string): { id: number; name: string; count: number }[] {
  const counts = new Map<number, number>();
  for (const film of catalogue.films) {
    for (const id of film.watch[region]?.f ?? []) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([id, count]) => ({ id, name: catalogue.providers[id]?.n ?? `Provider ${id}`, count }))
    .sort((a, b) => b.count - a.count);
}
