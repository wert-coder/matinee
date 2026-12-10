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
  const ownerKey = taste.ownerId ?? "guest";
  const ownerRef = useRef(ownerKey);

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
    const identityChanged = ownerRef.current !== ownerKey;
    ownerRef.current = ownerKey;
    if (identityChanged) {
      // Never let one account's feed stand in for another account (or a guest)
      // while the replacement request is in flight.
      setData(null);
      setLoading(true);
      setRefreshing(false);
      first.current = true;
    }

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
  }, [ratingKey, watchlistKey, taste.region, ownerKey, nonce]);

  return {
    data,
    loading,
    refreshing,
    error,
    reload: () => setNonce((value) => value + 1),
  };
}

interface FilmFailure {
  id: number;
  message: string;
}

export function useFilmData(id: number) {
  const { catalogue, byId } = useCatalogue();
  const [remote, setRemote] = useState<{ id: number; response: FilmResponse } | null>(null);
  const [failure, setFailure] = useState<FilmFailure | null>(null);

  useEffect(() => {
    if (byId.has(id)) {
      setRemote(null);
      setFailure(null);
      return;
    }
    const controller = new AbortController();
    setFailure(null);
    api
      .film(id, controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) setRemote({ id, response });
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setFailure({
          id,
          message: reason instanceof Error ? reason.message : "We couldn't load this film.",
        });
      });
    return () => controller.abort();
  }, [id, byId]);

  // Key the result to the current id so a previous film can never render under
  // a new URL while its request is still in flight (or after it fails).
  const current = remote?.id === id ? remote.response : null;
  const error = failure?.id === id ? failure.message : null;
  const film = byId.get(id) ?? current?.film ?? null;
  const providers = current?.providers ?? catalogue?.providers ?? {};
  const loading = !film && !error;
  return { film, providers, loading, error, catalogueLoading: !catalogue && loading };
}

export function useSimilar(film: Film | null) {
  const [result, setResult] = useState<{ id: number; picks: Pick[] } | null>(null);
  const [failure, setFailure] = useState<FilmFailure | null>(null);
  const [attempt, setAttempt] = useState(0);

  const filmId = film?.id ?? null;

  useEffect(() => {
    if (!film || filmId === null) {
      setResult(null);
      setFailure(null);
      return;
    }
    const id = filmId;
    const controller = new AbortController();
    setResult(null);
    setFailure(null);
    api
      .similar(film, controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) setResult({ id, picks: response.picks });
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setFailure({
          id,
          message: reason instanceof Error ? reason.message : "Similar films are unavailable.",
        });
      });
    return () => controller.abort();
    // The id is the query identity: a cold catalogue can replace the remote film
    // object with an equal catalogue film, and that must not refetch the row.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filmId, attempt]);

  const current = film && result?.id === film.id ? result : null;
  const error = film && failure?.id === film.id ? failure.message : null;
  const loading = Boolean(film) && !current && !error;
  return { picks: current?.picks ?? [], loading, error, reload: () => setAttempt((value) => value + 1) };
}

export function useExplain(film: Film | null) {
  const taste = useTaste();
  const [result, setResult] = useState<{ key: string; data: ExplainResponse } | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const [attempt, setAttempt] = useState(0);

  const ratingKey = useMemo(
    () =>
      Object.entries(taste.ratings)
        .sort((a, b) => Number(a[0]) - Number(b[0]))
        .map(([id, value]) => `${id}:${value}`)
        .join(","),
    [taste.ratings],
  );
  // Watchlist toggles and sync status commits replace the taste snapshot but do not
  // change the explain query. Keep these arrays stable so only ratings refetch it.
  const likes = useMemo(() => likedFilms(taste), [ratingKey]);
  const passes = useMemo(() => passedFilms(taste), [ratingKey]);
  const filmId = film?.id ?? null;
  const queryKey =
    film && likes.length
      ? `${film.id}:${likes.map((entry) => entry.id).join(",")}:${passes.map((entry) => entry.id).join(",")}`
      : null;

  useEffect(() => {
    if (!film || !queryKey) {
      setResult(null);
      setFailure(null);
      return;
    }
    const key = queryKey;
    const controller = new AbortController();
    setResult(null);
    setFailure(null);
    api
      .explain(film, likes, passes, controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) setResult({ key, data: response });
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setFailure({
          key,
          message: reason instanceof Error ? reason.message : "Couldn't read the threads between this film and your taste.",
        });
      });
    return () => controller.abort();
    // The id and rating key are the query identity. The same film can arrive first
    // from /api/films and then from the cold catalogue; that object swap is not a
    // reason to ask the explain endpoint again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filmId, likes, passes, queryKey, attempt]);

  const current = queryKey && result?.key === queryKey ? result.data : null;
  const error = queryKey && failure?.key === queryKey ? failure.message : null;
  const loading = Boolean(queryKey) && !current && !error;
  return { data: current, loading, error, reload: () => setAttempt((value) => value + 1) };
}
