export interface Movie {
  id: number;
  title: string;
  year: number | null;
  genres: string[];
  tags: string[];
  ratings: number;
  mean: number;
  popularity: number;
}

export interface RatingEntry {
  id: number;
  rating: number;
}

export interface Because {
  id: number;
  title: string;
  year: number | null;
  rating: number;
}

export interface Recommendation {
  movie: Movie;
  predicted: number;
  because: Because | null;
}

export interface RecommendationRow {
  seed: Because;
  items: Movie[];
}

export interface Profile {
  count: number;
  mean: number;
  genres: { name: string; affinity: number; count: number }[];
  decades: { decade: number; count: number }[];
  topRated: Movie[];
  watched: number;
}

export interface RecommendResponse {
  profile: Profile;
  picks: Recommendation[];
  rows: RecommendationRow[];
}

export interface MovieListResponse {
  items: Movie[];
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
}

export interface SimilarItem {
  movie: Movie;
  similarity: number;
}

export interface FilmResponse {
  movie: Movie;
  similar: SimilarItem[];
  model: { factors: number; meanRating: number };
}

export interface Meta {
  built: string;
  dataset: {
    name: string;
    ratings: number;
    users: number;
    films: number;
    sparsity: number;
    source: string;
  };
  model: {
    kind: string;
    factors: number;
    lambdaP: number;
    lambdaU: number;
    lambdaI: number;
    mu: number;
    weights: { quality: number; genre: number; popularity: number };
    quantisation: string;
  };
  evaluation: {
    protocol: { split: string; candidates: string; users: number; testUsers: number };
    test: Record<string, { ndcg10: number; hr10: number; mrr10: number }>;
  };
  genres: string[];
  films: number;
}

export interface Prediction {
  id: number;
  predicted: number;
}
