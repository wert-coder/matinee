/// <reference types="@cloudflare/workers-types" />

interface Env {
  ASSETS: Fetcher;
}

interface RawMovie {
  i: number;
  t: string;
  y: number | null;
  g: number[];
  n: number;
  m: number;
  p: number;
  tg: string[];
}

interface Movie {
  id: number;
  title: string;
  year: number | null;
  genres: string[];
  tags: string[];
  ratings: number;
  mean: number;
  popularity: number;
}

interface ParsedRating {
  idx: number;
  id: number;
  rating: number;
}

interface Meta {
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
  artifacts: { model: string; catalog: string };
}

interface Model {
  meta: Meta;
  raw: RawMovie[];
  movies: Movie[];
  byId: Map<number, number>;
  searchText: string[];
  dim: number;
  count: number;
  factors: Int8Array;
  scales: Float32Array;
  inv: Float32Array;
  bias: Float32Array;
  biasMean: number;
  biasStd: number;
  norms: Float32Array;
  mu: number;
  lambdaP: number;
  lambdaU: number;
  weights: { quality: number; genre: number; popularity: number };
  genres: string[];
  sortedPopular: Int32Array;
  sortedRating: Int32Array;
  sortedYear: Int32Array;
  sortedTitle: Int32Array;
  titlesLower: string[];
}

const MODEL_ROOT = "/model";
const MAX_RATINGS = 1000;
const MAX_BODY_BYTES = 64 * 1024;

let modelPromise: Promise<Model> | null = null;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (!url.pathname.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }

    try {
      return await handleApi(request, env, url);
    } catch (error) {
      console.error("api failure", error);
      return json(
        { error: "The recommendation engine failed to load. Try again." },
        { status: 503 },
      );
    }
  },
} satisfies ExportedHandler<Env>;

async function handleApi(request: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname.replace(/\/+$/, "") || "/";

  if (path === "/api/health") {
    return json({ ok: true, warm: modelPromise !== null });
  }

  if (path === "/api/meta" && request.method === "GET") {
    const model = await getModel(request, env);
    return json(
      {
        ...model.meta,
        films: model.count,
        genres: model.genres,
      },
      { headers: { "cache-control": "public, max-age=300" } },
    );
  }

  if (path === "/api/movies" && request.method === "GET") {
    const model = await getModel(request, env);
    return listMovies(model, url);
  }

  const detail = path.match(/^\/api\/movies\/(\d+)(\/similar)?$/);
  if (detail && request.method === "GET") {
    const model = await getModel(request, env);
    const idx = model.byId.get(Number(detail[1]));
    if (idx === undefined) return json({ error: "Film not found." }, { status: 404 });
    if (detail[2]) {
      const limit = clampInt(url.searchParams.get("limit"), 4, 24, 12);
      return json({
        items: similarItems(model, idx, limit, new Set<number>()),
      });
    }
    return json({
      movie: model.movies[idx],
      similar: similarItems(model, idx, 12, new Set<number>()),
      model: {
        factors: model.dim,
        meanRating: model.mu,
      },
    });
  }

  if (path === "/api/recommend" && request.method === "POST") {
    const model = await getModel(request, env);
    const body = await readJson(request);
    const parsed = parseRatings(model, body);
    const exclude = parseIds(body.exclude);
    return json(recommend(model, parsed, exclude));
  }

  if (path === "/api/predict" && request.method === "POST") {
    const model = await getModel(request, env);
    const body = await readJson(request);
    const parsed = parseRatings(model, body);
    const ids = Array.isArray(body.ids) ? body.ids.slice(0, 50) : [];
    return json({ predictions: predictMany(model, parsed, ids) });
  }

  if (path === "/api/taste" && request.method === "POST") {
    const model = await getModel(request, env);
    const body = await readJson(request);
    const parsed = parseRatings(model, body);
    const profile = buildProfile(model, parsed);
    return json(profilePayload(model, parsed, profile));
  }

  return json({ error: "Not found." }, { status: 404 });
}

async function getModel(request: Request, env: Env): Promise<Model> {
  if (!modelPromise) {
    modelPromise = loadModel(env, new URL(request.url).origin).catch((error) => {
      modelPromise = null;
      throw error;
    });
  }
  return modelPromise;
}

async function fetchAsset(env: Env, origin: string, path: string): Promise<Response> {
  const response = await env.ASSETS.fetch(new Request(new URL(path, origin)));
  if (!response.ok) {
    throw new Error(`model asset ${path} returned ${response.status}`);
  }
  return response;
}

async function loadModel(env: Env, origin: string): Promise<Model> {
  const [catalogRes, metaRes, binaryRes] = await Promise.all([
    fetchAsset(env, origin, `${MODEL_ROOT}/catalog.json`),
    fetchAsset(env, origin, `${MODEL_ROOT}/meta.json`),
    fetchAsset(env, origin, `${MODEL_ROOT}/model.bin`),
  ]);

  const [raw, meta, buffer] = await Promise.all([
    catalogRes.json<RawMovie[]>(),
    metaRes.json<Meta>(),
    binaryRes.arrayBuffer(),
  ]);

  const view = new DataView(buffer);
  const magic =
    String.fromCharCode(view.getUint8(0)) +
    String.fromCharCode(view.getUint8(1)) +
    String.fromCharCode(view.getUint8(2)) +
    String.fromCharCode(view.getUint8(3));
  if (magic !== "MTN1") throw new Error("unrecognised model binary");

  const dim = view.getUint16(4, true);
  const count = view.getUint32(6, true);
  if (count !== raw.length) {
    throw new Error(`catalog (${raw.length}) and factors (${count}) disagree`);
  }
  if (dim !== meta.model.factors) throw new Error("factor dimension mismatch");

  let offset = 10;
  const scales = new Float32Array(buffer.slice(offset, offset + dim * 4));
  offset += dim * 4;
  const inv = new Float32Array(buffer.slice(offset, offset + dim * dim * 4));
  offset += dim * dim * 4;
  const bias = new Float32Array(buffer.slice(offset, offset + count * 4));
  offset += count * 4;
  const factors = new Int8Array(buffer, offset, count * dim);

  const movies: Movie[] = new Array(count);
  const byId = new Map<number, number>();
  const searchText: string[] = new Array(count);
  const titlesLower: string[] = new Array(count);
  const norms = new Float32Array(count);
  let biasSum = 0;
  let biasSq = 0;

  for (let idx = 0; idx < count; idx += 1) {
    const item = raw[idx];
    const genres = item.g.map((g) => meta.genres[g]).filter(Boolean);
    const movie: Movie = {
      id: item.i,
      title: item.t,
      year: item.y,
      genres,
      tags: item.tg ?? [],
      ratings: item.n,
      mean: item.m,
      popularity: item.p,
    };
    movies[idx] = movie;
    byId.set(item.i, idx);
    titlesLower[idx] = item.t.toLowerCase();
    searchText[idx] = `${item.t} ${item.tg?.join(" ") ?? ""}`.toLowerCase();

    let norm = 0;
    const base = idx * dim;
    for (let d = 0; d < dim; d += 1) {
      const value = factors[base + d] * scales[d];
      norm += value * value;
    }
    norms[idx] = Math.sqrt(norm);
    biasSum += bias[idx];
    biasSq += bias[idx] * bias[idx];
  }

  const biasMean = biasSum / count;
  const biasStd = Math.sqrt(Math.max(biasSq / count - biasMean * biasMean, 1e-9));

  return {
    meta,
    raw,
    movies,
    byId,
    searchText,
    dim,
    count,
    factors,
    scales,
    inv,
    bias,
    biasMean,
    biasStd,
    norms,
    mu: meta.model.mu,
    lambdaP: meta.model.lambdaP,
    lambdaU: meta.model.lambdaU,
    weights: meta.model.weights,
    genres: meta.genres,
    sortedPopular: sortedIndices(count, (a, b) => raw[b].n - raw[a].n),
    sortedRating: sortedIndices(
      count,
      (a, b) => raw[b].m - raw[a].m || raw[b].n - raw[a].n,
    ),
    sortedYear: sortedIndices(
      count,
      (a, b) => (raw[b].y ?? 0) - (raw[a].y ?? 0) || raw[b].n - raw[a].n,
    ),
    sortedTitle: sortedIndices(count, (a, b) =>
      titlesLower[a].localeCompare(titlesLower[b]),
    ),
    titlesLower,
  };
}

function sortedIndices(count: number, compare: (a: number, b: number) => number): Int32Array {
  const indices = new Int32Array(count);
  for (let i = 0; i < count; i += 1) indices[i] = i;
  return indices.sort(compare);
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new Error("request body too large");
  if (!text) return {};
  const parsed = JSON.parse(text) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("expected a JSON object");
  }
  return parsed as Record<string, unknown>;
}

function parseIds(value: unknown): Set<number> {
  if (!Array.isArray(value)) return new Set();
  const ids = new Set<number>();
  for (const entry of value.slice(0, MAX_RATINGS)) {
    const id = Number(entry);
    if (Number.isInteger(id) && id > 0) ids.add(id);
  }
  return ids;
}

function parseRatings(model: Model, body: Record<string, unknown>): ParsedRating[] {
  if (!Array.isArray(body.ratings)) return [];
  const deduped = new Map<number, number>();
  for (const entry of body.ratings.slice(0, MAX_RATINGS)) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const id = Number(record.id);
    const rating = Number(record.rating);
    if (!Number.isFinite(id) || !Number.isFinite(rating)) continue;
    if (!model.byId.has(id)) continue;
    deduped.set(id, Math.min(5, Math.max(0.5, rating)));
  }
  return [...deduped.entries()].map(([id, rating]) => ({
    idx: model.byId.get(id) as number,
    id,
    rating,
  }));
}

interface Profile {
  count: number;
  mean: number;
  userBias: number;
  vector: Float32Array;
  genreAffinity: Float32Array;
  genreCounts: Uint16Array;
  rated: Set<number>;
}

function buildProfile(model: Model, ratings: ParsedRating[]): Profile {
  const { dim } = model;
  const vector = new Float32Array(dim);
  const rated = new Set<number>();
  if (ratings.length === 0) {
    return {
      count: 0,
      mean: model.mu,
      userBias: 0,
      vector,
      genreAffinity: new Float32Array(model.genres.length),
      genreCounts: new Uint16Array(model.genres.length),
      rated,
    };
  }

  let total = 0;
  let biasResidual = 0;
  for (const rating of ratings) {
    total += rating.rating;
    biasResidual += rating.rating - model.mu - model.bias[rating.idx];
    rated.add(rating.idx);
  }
  const userBias = biasResidual / (model.lambdaU + ratings.length);
  const mean = total / ratings.length;

  const raw = new Float32Array(dim);
  const genreSums = new Float32Array(model.genres.length);
  const genreCounts = new Uint16Array(model.genres.length);

  for (const rating of ratings) {
    const residual =
      rating.rating - model.mu - userBias - model.bias[rating.idx];
    const base = rating.idx * dim;
    for (let d = 0; d < dim; d += 1) {
      raw[d] += residual * model.factors[base + d] * model.scales[d];
    }
    const deviation = rating.rating - mean;
    for (const genre of model.raw[rating.idx].g) {
      genreSums[genre] += deviation;
      genreCounts[genre] += 1;
    }
  }

  // p = A^-1 * raw, with A^-1 stored row-major and symmetric.
  for (let row = 0; row < dim; row += 1) {
    let value = 0;
    const base = row * dim;
    for (let col = 0; col < dim; col += 1) {
      value += model.inv[base + col] * raw[col];
    }
    vector[row] = value;
  }

  const genreAffinity = new Float32Array(model.genres.length);
  for (let g = 0; g < model.genres.length; g += 1) {
    genreAffinity[g] = genreSums[g] / (genreCounts[g] + 8);
  }

  return {
    count: ratings.length,
    mean,
    userBias,
    vector,
    genreAffinity,
    genreCounts,
    rated,
  };
}

function itemDot(model: Model, idx: number, vector: Float32Array): number {
  const base = idx * model.dim;
  let value = 0;
  for (let d = 0; d < model.dim; d += 1) {
    value += model.factors[base + d] * model.scales[d] * vector[d];
  }
  return value;
}

function genreScore(model: Model, idx: number, affinity: Float32Array): number {
  const genres = model.raw[idx].g;
  if (genres.length === 0) return 0;
  let score = 0;
  for (const genre of genres) score += affinity[genre];
  return score / genres.length;
}

function cosine(model: Model, a: number, b: number): number {
  let dot = 0;
  const baseA = a * model.dim;
  const baseB = b * model.dim;
  for (let d = 0; d < model.dim; d += 1) {
    dot +=
      model.factors[baseA + d] *
      model.scales[d] *
      model.factors[baseB + d] *
      model.scales[d];
  }
  const denom = model.norms[a] * model.norms[b];
  return denom > 1e-9 ? dot / denom : 0;
}

function genreOverlap(model: Model, a: number, b: number): number {
  const ga = model.raw[a].g;
  const gb = model.raw[b].g;
  if (!ga.length || !gb.length) return 0;
  let shared = 0;
  for (const g of ga) if (gb.includes(g)) shared += 1;
  return shared / (ga.length + gb.length - shared);
}

function meanStd(values: Float32Array, indices: number[]): [number, number] {
  if (!indices.length) return [0, 1];
  let sum = 0;
  for (const idx of indices) sum += values[idx];
  const mean = sum / indices.length;
  let squares = 0;
  for (const idx of indices) {
    const delta = values[idx] - mean;
    squares += delta * delta;
  }
  return [mean, Math.sqrt(squares / indices.length) || 1];
}

interface Candidate {
  idx: number;
  score: number;
  affinity: number;
}

function recommend(
  model: Model,
  ratings: ParsedRating[],
  hiddenIds: Set<number>,
): {
  profile: ReturnType<typeof profilePayload>;
  picks: ReturnType<typeof pickPayload>[];
  rows: { seed: ReturnType<typeof seedPayload>; items: Movie[] }[];
} {
  const profile = buildProfile(model, ratings);
  const excluded = new Set(profile.rated);
  for (const id of hiddenIds) {
    const idx = model.byId.get(id);
    if (idx !== undefined) excluded.add(idx);
  }

  const eligible: number[] = [];
  for (let idx = 0; idx < model.count; idx += 1) {
    if (!excluded.has(idx)) eligible.push(idx);
  }

  const affinityValues = new Float32Array(model.count);
  const genreValues = new Float32Array(model.count);
  for (const idx of eligible) {
    affinityValues[idx] = itemDot(model, idx, profile.vector);
    genreValues[idx] = genreScore(model, idx, profile.genreAffinity);
  }

  const [affinityMean, affinityStd] = meanStd(affinityValues, eligible);
  const [genreMean, genreStd] = meanStd(genreValues, eligible);

  const candidates: Candidate[] = eligible.map((idx) => {
    const affinity = affinityValues[idx];
    const score =
      (affinity - affinityMean) / affinityStd +
      model.weights.quality * ((model.bias[idx] - model.biasMean) / model.biasStd) +
      model.weights.genre * ((genreValues[idx] - genreMean) / genreStd) +
      model.weights.popularity * model.raw[idx].p;
    return { idx, score, affinity };
  });
  candidates.sort((a, b) => b.score - a.score);

  const picks = candidates.slice(0, 12).map((candidate) =>
    pickPayload(model, candidate, profile, ratings),
  );

  const seeds = ratings
    .filter((rating) => rating.rating >= 4)
    .sort(
      (a, b) =>
        b.rating - a.rating || model.raw[b.idx].n - model.raw[a.idx].n,
    )
    .slice(0, 2);

  const used = new Set<number>();
  for (const seed of seeds) used.add(model.raw[seed.idx].i);
  for (const pick of picks) used.add(pick.movie.id);

  const rows = seeds.map((seed) => {
    const ranked: { idx: number; score: number }[] = [];
    for (const idx of eligible) {
      if (used.has(model.raw[idx].i)) continue;
      const score =
        cosine(model, seed.idx, idx) +
        0.18 * genreOverlap(model, seed.idx, idx) +
        0.06 * model.raw[idx].p;
      ranked.push({ idx, score });
    }
    ranked.sort((a, b) => b.score - a.score);
    const items = ranked.slice(0, 8);
    for (const item of items) used.add(model.raw[item.idx].i);
    return {
      seed: seedPayload(seed, model.movies),
      items: items.map((item) => model.movies[item.idx]),
    };
  });

  return {
    profile: profilePayload(model, ratings, profile),
    picks,
    rows,
  };
}

function predictedRating(
  model: Model,
  idx: number,
  profile: Profile,
  affinity: number,
): number {
  const value =
    model.mu + profile.userBias + model.bias[idx] + affinity;
  return Math.round(Math.min(5, Math.max(0.5, value)) * 10) / 10;
}

function pickPayload(
  model: Model,
  candidate: Candidate,
  profile: Profile,
  ratings: ParsedRating[],
): {
  movie: Movie;
  predicted: number;
  because: { id: number; title: string; year: number | null; rating: number } | null;
} {
  let because: {
    id: number;
    title: string;
    year: number | null;
    rating: number;
  } | null = null;

  let bestSimilarity = -Infinity;
  for (const rating of ratings) {
    if (rating.rating < 4) continue;
    const similarity =
      cosine(model, candidate.idx, rating.idx) +
      0.12 * genreOverlap(model, candidate.idx, rating.idx);
    if (similarity > bestSimilarity) {
      bestSimilarity = similarity;
      const movie = model.movies[rating.idx];
      because = {
        id: movie.id,
        title: movie.title,
        year: movie.year,
        rating: rating.rating,
      };
    }
  }

  if (bestSimilarity < 0.08) because = null;

  return {
    movie: model.movies[candidate.idx],
    predicted: predictedRating(model, candidate.idx, profile, candidate.affinity),
    because,
  };
}

function seedPayload(
  rating: ParsedRating,
  movies: Movie[],
): { id: number; title: string; year: number | null; rating: number } {
  const movie = movies[rating.idx];
  return {
    id: movie.id,
    title: movie.title,
    year: movie.year,
    rating: rating.rating,
  };
}

function profilePayload(
  model: Model,
  ratings: ParsedRating[],
  profile: Profile,
): {
  count: number;
  mean: number;
  genres: { name: string; affinity: number; count: number }[];
  decades: { decade: number; count: number }[];
  topRated: Movie[];
  watched: number;
} {
  const genres = model.genres
    .map((name, idx) => ({
      name,
      affinity: Math.round(profile.genreAffinity[idx] * 1000) / 1000,
      count: profile.genreCounts[idx],
    }))
    .filter((genre) => genre.count > 0)
    .sort((a, b) => b.affinity - a.affinity || b.count - a.count)
    .slice(0, 10);

  const decadeCounts = new Map<number, number>();
  for (const rating of ratings) {
    const year = model.raw[rating.idx].y;
    if (!year) continue;
    const decade = Math.floor(year / 10) * 10;
    decadeCounts.set(decade, (decadeCounts.get(decade) ?? 0) + 1);
  }
  const decades = [...decadeCounts.entries()]
    .map(([decade, count]) => ({ decade, count }))
    .sort((a, b) => b.count - a.count);

  const topRated = ratings
    .slice()
    .sort((a, b) => b.rating - a.rating || model.raw[b.idx].n - model.raw[a.idx].n)
    .slice(0, 5)
    .map((rating) => model.movies[rating.idx]);

  return {
    count: profile.count,
    mean: Math.round(profile.mean * 100) / 100,
    genres,
    decades,
    topRated,
    watched: profile.count,
  };
}

function similarItems(
  model: Model,
  idx: number,
  limit: number,
  excluded: Set<number>,
): { movie: Movie; similarity: number }[] {
  const ranked: { idx: number; score: number }[] = [];
  for (let other = 0; other < model.count; other += 1) {
    if (other === idx || excluded.has(other)) continue;
    const score =
      cosine(model, idx, other) +
      0.2 * genreOverlap(model, idx, other) +
      0.03 * model.raw[other].p;
    ranked.push({ idx: other, score });
  }
  ranked.sort((a, b) => b.score - a.score);
  return ranked.slice(0, limit).map((item) => ({
    movie: model.movies[item.idx],
    similarity: Math.round(item.score * 1000) / 1000,
  }));
}

function predictMany(
  model: Model,
  ratings: ParsedRating[],
  ids: unknown[],
): { id: number; predicted: number }[] {
  const profile = buildProfile(model, ratings);
  const predictions: { id: number; predicted: number }[] = [];
  for (const rawId of ids) {
    const id = Number(rawId);
    const idx = model.byId.get(id);
    if (idx === undefined) continue;
    const affinity = itemDot(model, idx, profile.vector);
    predictions.push({
      id,
      predicted: predictedRating(model, idx, profile, affinity),
    });
  }
  return predictions;
}

function listMovies(model: Model, url: URL): Response {
  const idList = url.searchParams.get("ids");
  if (idList) {
    const seen = new Set<number>();
    const items: Movie[] = [];
    for (const part of idList.split(",")) {
      const id = Number(part);
      if (!Number.isInteger(id) || seen.has(id)) continue;
      seen.add(id);
      const idx = model.byId.get(id);
      if (idx !== undefined) items.push(model.movies[idx]);
      if (items.length >= 300) break;
    }
    return json({
      items,
      total: items.length,
      offset: 0,
      limit: items.length,
      hasMore: false,
    });
  }

  const query = (url.searchParams.get("q") ?? "").trim().toLowerCase();
  const genreName = url.searchParams.get("genre");
  const decade = url.searchParams.get("decade");
  const sort = url.searchParams.get("sort") ?? "popular";
  const offset = clampInt(url.searchParams.get("offset"), 0, 100000, 0);
  const limit = clampInt(url.searchParams.get("limit"), 1, 100, 60);
  const exclude = new Set<number>();
  for (const part of (url.searchParams.get("exclude") ?? "").split(",")) {
    const id = Number(part);
    if (Number.isInteger(id) && id > 0) exclude.add(id);
  }

  let genreIdx = -1;
  if (genreName) genreIdx = model.genres.indexOf(genreName);
  const decadeYear = decade ? Number(decade) : null;
  const terms = query.split(/\s+/).filter(Boolean);
  const yearQuery = terms.length === 1 && /^\d{4}$/.test(terms[0]) ? Number(terms[0]) : null;

  const matches: number[] = [];
  for (let idx = 0; idx < model.count; idx += 1) {
    const item = model.raw[idx];
    if (exclude.has(item.i)) continue;
    if (genreIdx >= 0 && !item.g.includes(genreIdx)) continue;
    if (decadeYear !== null && Number.isFinite(decadeYear)) {
      if (!item.y || Math.floor(item.y / 10) * 10 !== decadeYear) continue;
    }
    if (yearQuery !== null && item.y !== yearQuery) continue;
    if (terms.length && yearQuery === null) {
      const text = model.searchText[idx];
      if (!terms.every((term) => text.includes(term))) continue;
    }
    matches.push(idx);
  }

  let ordered: number[];
  if (!query && !genreName && decade === null) {
    const base =
      sort === "rating"
        ? model.sortedRating
        : sort === "year"
          ? model.sortedYear
          : sort === "title"
            ? model.sortedTitle
            : model.sortedPopular;
    ordered = [...base];
  } else {
    ordered = matches;
    ordered.sort((a, b) => {
      if (sort === "rating") return model.raw[b].m - model.raw[a].m || model.raw[b].n - model.raw[a].n;
      if (sort === "year") return (model.raw[b].y ?? 0) - (model.raw[a].y ?? 0) || model.raw[b].n - model.raw[a].n;
      if (sort === "title") return model.titlesLower[a].localeCompare(model.titlesLower[b]);
      return model.raw[b].n - model.raw[a].n;
    });
  }

  if (!query && !genreName && decade === null) {
    ordered = ordered.filter((idx) => !exclude.has(model.raw[idx].i));
  }

  const total = ordered.length;
  const page = ordered.slice(offset, offset + limit);
  return json({
    items: page.map((idx) => model.movies[idx]),
    total,
    offset,
    limit,
    hasMore: offset + page.length < total,
  });
}

function clampInt(value: string | number | null, min: number, max: number, fallback: number): number {
  const parsed = typeof value === "number" ? value : Number(value ?? NaN);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(parsed)));
}

function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json; charset=utf-8");
  if (!headers.has("cache-control")) headers.set("cache-control", "no-store");
  return new Response(JSON.stringify(data), { ...init, headers });
}
