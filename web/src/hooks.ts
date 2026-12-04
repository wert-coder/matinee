import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";
import { useCatalogue } from "./catalogue";
import { likedFilms, passedFilms, useTaste } from "./store";
import type { ExplainResponse, Film, FilmResponse, Pick, RecommendationResponse } from "./types";

export function useRecommendations() {
  const taste = useTaste();
  const [data, setData] = useState<RecommendationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const first = useRef(true);

  const ratingKey = useMemo(
    () =>
      Object.entries(taste.ratings)
        .sort((a, b) => Number(a[0]) - Number(b[0]))
        .map(([id, value]) => `${id}:${value}`)
        .join(","),
    [taste.ratings],
  );

  const watchlistKey = useMemo(
    () => [...taste.watchlist].sort((a, b) => a - b).join(","),
    [taste.watchlist],
  );

  useEffect(() => {
    const controller = new AbortController();
    const delay = first.current ? 0 : 220;
    if (!first.current) setRefreshing(true);
    setError(null);

    const timer = window.setTimeout(() => {
      api
        .recommend(likedFilms(taste), passedFilms(taste), taste.watchlist, taste.region, controller.signal)
        .then((response) => {
          if (controller.signal.aborted) return;
          setData(response);
          setError(null);
        })
        .catch((reason: unknown) => {
          if (controller.signal.aborted) return;
          setError(reason instanceof Error ? reason.message : "Couldn't update your picks.");
        })
        .finally(() => {
          if (controller.signal.aborted) return;
          setLoading(false);
          setRefreshing(false);
          first.current = false;
        });
    }, delay);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // The keys are the actual dependencies; the snapshot object changes on every save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ratingKey, watchlistKey, taste.region, nonce]);

  return {
    data,
    loading,
    refreshing,
    error,
    reload: () => setNonce((value) => value + 1),
  };
}

export function useFilmData(id: number) {
  const { catalogue, byId } = useCatalogue();
  const [remote, setRemote] = useState<FilmResponse | null>(null);
  const [loading, setLoading] = useState(!byId.has(id));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (byId.has(id)) {
      setLoading(false);
      setError(null);
      setRemote(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api
      .film(id, controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) setRemote(response);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : "We couldn't load this film.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id, byId]);

  const film = byId.get(id) ?? remote?.film ?? null;
  const providers = remote?.providers ?? catalogue?.providers ?? {};
  return { film, providers, loading, error, catalogueLoading: !catalogue && loading };
}

export function useSimilar(film: Film | null) {
  const [picks, setPicks] = useState<Pick[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!film) {
      setPicks([]);
      setError(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api
      .similar(film, controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) setPicks(response.picks);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : "Similar films are unavailable.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [film, attempt]);

  return { picks, loading, error, reload: () => setAttempt((value) => value + 1) };
}

export function useExplain(film: Film | null) {
  const taste = useTaste();
  const [data, setData] = useState<ExplainResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const likes = useMemo(() => likedFilms(taste), [taste]);
  const passes = useMemo(() => passedFilms(taste), [taste]);

  useEffect(() => {
    if (!film || !likes.length) {
      setData(null);
      setError(null);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api
      .explain(film, likes, passes, controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) setData(response);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setData(null);
        setError(reason instanceof Error ? reason.message : "Couldn't read the threads between this film and your taste.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [film, likes, passes, attempt]);

  return { data, loading, error, reload: () => setAttempt((value) => value + 1) };
}
