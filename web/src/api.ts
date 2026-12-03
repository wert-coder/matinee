import type {
  FilmResponse,
  Meta,
  MovieListResponse,
  Prediction,
  Profile,
  RatingEntry,
  RecommendResponse,
} from "./types";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // keep the status message
    }
    throw new ApiError(message, response.status);
  }

  return (await response.json()) as T;
}

function post<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  return request<T>(path, {
    method: "POST",
    body: JSON.stringify(body),
    signal,
  });
}

export interface MovieQuery {
  q?: string;
  genre?: string;
  decade?: string;
  sort?: string;
  offset?: number;
  limit?: number;
}

export const api = {
  meta(signal?: AbortSignal): Promise<Meta> {
    return request<Meta>("/api/meta", { signal });
  },

  movies(params: MovieQuery = {}, signal?: AbortSignal): Promise<MovieListResponse> {
    const search = new URLSearchParams();
    if (params.q) search.set("q", params.q);
    if (params.genre) search.set("genre", params.genre);
    if (params.decade) search.set("decade", params.decade);
    if (params.sort) search.set("sort", params.sort);
    if (params.offset) search.set("offset", String(params.offset));
    if (params.limit) search.set("limit", String(params.limit));
    return request<MovieListResponse>(`/api/movies?${search.toString()}`, { signal });
  },

  moviesByIds(ids: number[], signal?: AbortSignal): Promise<MovieListResponse> {
    const search = new URLSearchParams();
    search.set("ids", ids.join(","));
    return request<MovieListResponse>(`/api/movies?${search.toString()}`, { signal });
  },

  film(id: number, signal?: AbortSignal): Promise<FilmResponse> {
    return request<FilmResponse>(`/api/movies/${id}`, { signal });
  },

  recommend(ratings: RatingEntry[], exclude: number[], signal?: AbortSignal): Promise<RecommendResponse> {
    return post<RecommendResponse>("/api/recommend", { ratings, exclude }, signal);
  },

  taste(ratings: RatingEntry[], signal?: AbortSignal): Promise<Profile> {
    return post<Profile>("/api/taste", { ratings }, signal);
  },

  predict(ratings: RatingEntry[], ids: number[], signal?: AbortSignal): Promise<{ predictions: Prediction[] }> {
    return post<{ predictions: Prediction[] }>("/api/predict", { ratings, ids }, signal);
  },
};
