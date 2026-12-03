import { useEffect, useMemo, useState } from "react";
import { api } from "./api";
import { ratingEntries, type MatineeState } from "./store";
import type { Meta, Profile, RecommendResponse } from "./types";

let metaCache: Meta | null = null;
let metaPromise: Promise<Meta> | null = null;

export function useMeta(): Meta | null {
  const [meta, setMeta] = useState<Meta | null>(metaCache);

  useEffect(() => {
    if (metaCache) {
      setMeta(metaCache);
      return;
    }
    metaPromise ??= api.meta();
    let alive = true;
    metaPromise
      .then((value) => {
        metaCache = value;
        if (alive) setMeta(value);
      })
      .catch(() => {
        metaPromise = null;
      });
    return () => {
      alive = false;
    };
  }, []);

  return meta;
}

const recCache = new Map<string, RecommendResponse>();

export interface RecommendationState {
  data: RecommendResponse | null;
  loading: boolean;
  error: string | null;
}

export function useRecommendations(state: MatineeState, enabled: boolean) {
  const entries = useMemo(() => ratingEntries(state), [state.ratings]);
  const exclude = useMemo(() => [...state.watchlist].sort((a, b) => a - b), [state.watchlist]);
  const key = useMemo(() => JSON.stringify({ entries, exclude }), [entries, exclude]);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<RecommendationState>(() => ({
    data: null,
    loading: enabled,
    error: null,
  }));

  useEffect(() => {
    if (!enabled) {
      setResult({ data: null, loading: false, error: null });
      return;
    }

    const cached = recCache.get(key);
    if (cached) {
      setResult({ data: cached, loading: false, error: null });
      return;
    }

    setResult((previous) => ({ data: previous.data, loading: true, error: null }));
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      api
        .recommend(entries, exclude, controller.signal)
        .then((data) => {
          if (controller.signal.aborted) return;
          if (recCache.size > 24) {
            const oldest = recCache.keys().next().value;
            if (oldest) recCache.delete(oldest);
          }
          recCache.set(key, data);
          setResult({ data, loading: false, error: null });
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          const message = error instanceof Error ? error.message : "Could not load recommendations.";
          setResult((previous) => ({ data: previous.data, loading: false, error: message }));
        });
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [key, enabled, attempt, entries, exclude]);

  return {
    ...result,
    updating: enabled && result.loading && result.data !== null,
    retry: () => setAttempt((value) => value + 1),
  };
}

const tasteCache = new Map<string, Profile>();

export interface TasteState {
  data: Profile | null;
  loading: boolean;
  error: string | null;
}

export function useTaste(state: MatineeState, enabled: boolean) {
  const entries = useMemo(() => ratingEntries(state), [state.ratings]);
  const key = useMemo(() => JSON.stringify(entries), [entries]);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<TasteState>({ data: null, loading: enabled, error: null });

  useEffect(() => {
    if (!enabled) {
      setResult({ data: null, loading: false, error: null });
      return;
    }

    const cached = tasteCache.get(key);
    if (cached) {
      setResult({ data: cached, loading: false, error: null });
      return;
    }

    setResult((previous) => ({ data: previous.data, loading: true, error: null }));
    const controller = new AbortController();
    api
      .taste(entries, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        tasteCache.set(key, data);
        setResult({ data, loading: false, error: null });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : "Could not load your taste profile.";
        setResult((previous) => ({ data: previous.data, loading: false, error: message }));
      });

    return () => controller.abort();
  }, [key, enabled, attempt, entries]);

  return {
    ...result,
    retry: () => setAttempt((value) => value + 1),
  };
}

export function useDebouncedValue<T>(value: T, delay = 220): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
