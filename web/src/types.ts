export type RatingValue = 1 | -1;

export interface Film {
  id: number;
  title: string;
  year: number | null;
  releaseDate: string;
  runtime: number;
  overview: string;
  tagline: string;
  genres: string[];
  keywords: string[];
  director: string | null;
  cast: string[];
  language: string;
  voteAverage: number;
  voteCount: number;
  popularity: number;
  posterPath: string | null;
  backdropPath: string | null;
  trailerKey: string | null;
  watch: Record<string, WatchEntry>;
}

export interface WatchEntry {
  f?: number[];
  r?: number[];
  b?: number[];
}

export interface Provider {
  n: string;
  l: string | null;
}

export interface Catalogue {
  generatedAt: string;
  region: string;
  regions: string[];
  imageBase: string;
  providers: Record<number, Provider>;
  count: number;
  films: Film[];
}

export interface CatalogueMeta {
  generatedAt: string;
  count: number;
}

export interface Because {
  id: number;
  title: string;
  reason: string;
}

export interface Pick {
  id: number;
  score: number;
  match: number;
  because: Because | null;
  signals: string[];
}

export interface Signal {
  name: string;
  count: number;
}

export interface TasteProfile {
  count: number;
  loves: number;
  passes: number;
  genres: Signal[];
  keywords: Signal[];
  directors: Signal[];
  decades: Signal[];
  updatedAt: string | null;
}

export interface RecommendationRow {
  key: string;
  title: string;
  subtitle: string | null;
  picks: Pick[];
}

export interface RecommendationResponse {
  taste: TasteProfile;
  hero: Pick | null;
  rows: RecommendationRow[];
  starters: number[];
  generatedAt: string;
}

export interface SearchResult {
  id: number;
  title: string;
  year: number | null;
  posterPath: string | null;
  overview: string;
  voteAverage: number;
  voteCount: number;
  genres: string[];
  inCatalogue: boolean;
}

export interface SearchResponse {
  results: SearchResult[];
  query: string;
}

export interface FilmResponse {
  film: Film;
  providers: Record<number, Provider>;
  inCatalogue: boolean;
}

export interface ExplainResponse {
  match: number;
  reasons: string[];
  because: Because | null;
}

export interface SimilarResponse {
  picks: Pick[];
}

export interface User {
  id: string;
  email: string;
}

export interface ServerRating {
  film: Film;
  value: RatingValue;
}

export interface ServerState {
  user: User | null;
  ratings: ServerRating[];
  watchlist: Film[];
}

export interface GuestPayload {
  ratings: ServerRating[];
  watchlist: Film[];
}

export interface AuthResponse extends ServerState {}
