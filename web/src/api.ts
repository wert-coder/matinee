import type {
  AuthResponse,
  Catalogue,
  CatalogueMeta,
  ExplainResponse,
  Film,
  FilmResponse,
  GuestPayload,
  RecommendationResponse,
  SearchResponse,
  ServerState,
  SimilarResponse,
  TasteProfile,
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
    credentials: "same-origin",
    headers: {
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
  });

  if (!response.ok) {
    let message = response.status === 0 ? "You're offline." : `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // Keep the status message.
    }
    throw new ApiError(message, response.status);
  }

  return (await response.json()) as T;
}

function post<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  return request<T>(path, { method: "POST", body: JSON.stringify(body), signal });
}

export const api = {
  catalogue(signal?: AbortSignal): Promise<Catalogue> {
    return request<Catalogue>("/data/catalogue.json", { signal });
  },

  catalogueMeta(signal?: AbortSignal): Promise<CatalogueMeta> {
    return request<CatalogueMeta>("/data/catalogue.meta.json", { signal });
  },

  search(query: string, signal?: AbortSignal): Promise<SearchResponse> {
    return request<SearchResponse>(`/api/search?q=${encodeURIComponent(query)}`, { signal });
  },

  film(id: number, signal?: AbortSignal): Promise<FilmResponse> {
    return request<FilmResponse>(`/api/film/${id}`, { signal });
  },

  recommend(
    likes: Film[],
    passes: Film[],
    watchlist: number[],
    region: string,
    signal?: AbortSignal,
  ): Promise<RecommendationResponse> {
    return post<RecommendationResponse>(
      "/api/recommend",
      { likes, passes, watchlist, region },
      signal,
    );
  },

  similar(film: Film, signal?: AbortSignal): Promise<SimilarResponse> {
    return post<SimilarResponse>("/api/similar", { film, limit: 12 }, signal);
  },

  explain(
    film: Film,
    likes: Film[],
    passes: Film[],
    signal?: AbortSignal,
  ): Promise<ExplainResponse> {
    return post<ExplainResponse>("/api/explain", { film, likes, passes }, signal);
  },

  taste(likes: Film[], passes: Film[], signal?: AbortSignal): Promise<TasteProfile> {
    return post<TasteProfile>("/api/taste", { likes, passes }, signal);
  },

  me(): Promise<ServerState> {
    return request<ServerState>("/api/auth/me");
  },

  signup(email: string, password: string, guest: GuestPayload): Promise<AuthResponse> {
    return post<AuthResponse>("/api/auth/signup", { email, password, guest });
  },

  login(email: string, password: string, guest: GuestPayload): Promise<AuthResponse> {
    return post<AuthResponse>("/api/auth/login", { email, password, guest });
  },

  logout(): Promise<{ ok: true }> {
    return request<{ ok: true }>("/api/auth/logout", { method: "POST" });
  },

  deleteAccount(password: string): Promise<{ ok: true }> {
    return request<{ ok: true }>("/api/account", {
      method: "DELETE",
      body: JSON.stringify({ password }),
    });
  },

  putRating(film: Film, value: 1 | -1): Promise<{ ok: true }> {
    return request<{ ok: true }>(`/api/ratings/${film.id}`, {
      method: "PUT",
      body: JSON.stringify({ value, film }),
    });
  },

  deleteRating(id: number): Promise<{ ok: true }> {
    return request<{ ok: true }>(`/api/ratings/${id}`, { method: "DELETE" });
  },

  clearRatings(): Promise<{ ok: true }> {
    return request<{ ok: true }>("/api/ratings", { method: "DELETE" });
  },

  putWatchlist(film: Film): Promise<{ ok: true }> {
    return request<{ ok: true }>(`/api/watchlist/${film.id}`, {
      method: "PUT",
      body: JSON.stringify({ film }),
    });
  },

  deleteWatchlist(id: number): Promise<{ ok: true }> {
    return request<{ ok: true }>(`/api/watchlist/${id}`, { method: "DELETE" });
  },
};
