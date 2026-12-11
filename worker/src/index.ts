/// <reference types="@cloudflare/workers-types" />

import { parseFilm, parseFilmList, parseIdList } from "./film";
import { Recommender } from "./recommender";
import type {
  Catalogue,
  Film,
  FilmResponse,
  Provider,
  SearchResponse,
  SearchResult,
  ServerRating,
  ServerState,
  WatchEntry,
} from "./types";

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  TMDB_TOKEN?: string;
}

interface SessionUser {
  id: string;
  email: string;
  tokenHash: string;
}

interface SessionRow {
  user_id: string;
  email: string;
  expires_at: string;
}

interface RatingRow {
  film_json: string;
  value: number;
}

interface WatchlistRow {
  film_json: string;
}

interface GuestBody {
  guest?: unknown;
}

const COOKIE_NAME = "matinee_session";
const SESSION_SECONDS = 60 * 60 * 24 * 60;
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const REGION_SET = new Set(["US", "GB", "CA", "AU", "IN", "DE", "FR", "JP"]);
// Workers' production Web Crypto rejects PBKDF2 above 100,000 iterations.
// Local workerd does not enforce that ceiling, so this must stay at or below it.
const PASSWORD_ITERATIONS = 100_000;
const LEGACY_PASSWORD_ITERATIONS = 60_000;
const PASSWORD_PREFIX = "pbkdf2-sha256";
const DUMMY_SALT = "matinee-dummy-auth-salt";

interface AuthAttemptRow {
  count: number;
  reset_at: string;
}

interface PasswordRow {
  password_hash: string;
  password_salt: string;
}

class HttpError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const TMDB_GENRES: Record<number, string> = {
  28: "Action",
  12: "Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  10751: "Family",
  14: "Fantasy",
  36: "History",
  27: "Horror",
  10402: "Music",
  9648: "Mystery",
  10749: "Romance",
  878: "Science Fiction",
  10770: "TV Movie",
  53: "Thriller",
  10752: "War",
  37: "Western",
};

let cataloguePromise: Promise<Catalogue> | null = null;
let recommenderPromise: Promise<Recommender> | null = null;
const detailCache = new Map<number, FilmResponse>();
const DETAIL_CACHE_LIMIT = 80;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (!url.pathname.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }

    try {
      return await handleApi(request, env, url);
    } catch (reason) {
      if (reason instanceof HttpError) return error(reason.message, reason.status);
      // Never log request bodies, account emails, or client addresses.
      console.error("matinee api failure");
      return json(
        { error: "Something went wrong on our side. Try that again in a moment." },
        { status: 503 },
      );
    }
  },
} satisfies ExportedHandler<Env>;

async function handleApi(request: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();

  if (path === "/api/health" && method === "GET") {
    return json({
      ok: true,
      catalogueLoaded: cataloguePromise !== null,
      recommenderLoaded: recommenderPromise !== null,
      accounts: Boolean(env.DB),
      liveTmdb: Boolean(env.TMDB_TOKEN),
    });
  }

  if (path === "/api/search" && method === "GET") {
    return handleSearch(env, url);
  }

  if (path === "/api/img" || path.startsWith("/api/img/")) {
    if (method !== "GET") return error("Method not allowed.", 405);
    return handleImage(url);
  }

  if (path.startsWith("/api/film/") && method === "GET") {
    const match = path.match(/^\/api\/film\/(\d+)$/);
    if (!match) return error("Film not found.", 404);
    return handleFilm(env, url, Number(match[1]));
  }

  if (path === "/api/recommend" && method === "POST") {
    return handleRecommend(request, env, url);
  }

  if (path === "/api/similar" && method === "POST") {
    return handleSimilar(request, env, url);
  }

  if (path === "/api/explain" && method === "POST") {
    return handleExplain(request, env, url);
  }

  if (path === "/api/taste" && method === "POST") {
    return handleTaste(request, env, url);
  }

  if (path === "/api/auth/me" && method === "GET") {
    return handleMe(request, env);
  }

  if (path === "/api/auth/signup" && method === "POST") {
    return handleSignup(request, env, url);
  }

  if (path === "/api/auth/login" && method === "POST") {
    return handleLogin(request, env, url);
  }

  if (path === "/api/auth/logout" && method === "POST") {
    return handleLogout(request, env, url);
  }

  if (path === "/api/account" && method === "DELETE") {
    return handleDeleteAccount(request, env, url);
  }

  if (path === "/api/ratings" && method === "DELETE") {
    return handleClearRatings(request, env);
  }

  const ratingMatch = path.match(/^\/api\/ratings\/(\d+)$/);
  if (ratingMatch) {
    const filmId = Number(ratingMatch[1]);
    if (method === "PUT") return handlePutRating(request, env, filmId);
    if (method === "DELETE") return handleDeleteRating(request, env, filmId);
    return error("Method not allowed.", 405);
  }

  const watchlistMatch = path.match(/^\/api\/watchlist\/(\d+)$/);
  if (watchlistMatch) {
    const filmId = Number(watchlistMatch[1]);
    if (method === "PUT") return handlePutWatchlist(request, env, filmId);
    if (method === "DELETE") return handleDeleteWatchlist(request, env, filmId);
    return error("Method not allowed.", 405);
  }

  return error("Not found.", 404);
}

/* ------------------------------------------------------------------ */
/* Catalogue and recommendation routes                                 */
/* ------------------------------------------------------------------ */

function getCatalogue(env: Env, origin: string): Promise<Catalogue> {
  if (!cataloguePromise) {
    cataloguePromise = (async () => {
      const response = await env.ASSETS.fetch(
        new Request(new URL("/data/catalogue.json", origin), {
          headers: { accept: "application/json" },
        }),
      );
      if (!response.ok) throw new Error(`catalogue returned ${response.status}`);
      const catalogue = (await response.json()) as Catalogue;
      if (!Array.isArray(catalogue.films) || !catalogue.films.length) {
        throw new Error("catalogue is empty");
      }
      return catalogue;
    })().catch((reason) => {
      cataloguePromise = null;
      throw reason;
    });
  }
  return cataloguePromise;
}

async function getRecommender(env: Env, origin: string): Promise<Recommender> {
  if (!recommenderPromise) {
    recommenderPromise = getCatalogue(env, origin).then(
      (catalogue) => new Recommender(catalogue),
    );
    recommenderPromise.catch(() => {
      recommenderPromise = null;
    });
  }
  return recommenderPromise;
}

async function handleSearch(env: Env, url: URL): Promise<Response> {
  const query = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
  if (query.length < 2) {
    return json({ results: [], query } satisfies SearchResponse, {
      headers: { "cache-control": "public, max-age=60" },
    });
  }

  const catalogue = await getCatalogue(env, new URL(url).origin);
  const needle = normalise(query);
  if (!needle) {
    return json({ results: [], query } satisfies SearchResponse, {
      headers: { "cache-control": "public, max-age=60" },
    });
  }
  const results: SearchResult[] = [];

  const scored = catalogue.films
    .map((film) => ({ film, score: searchScore(film, needle) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  for (const { film } of scored) {
    results.push({
      id: film.id,
      title: film.title,
      year: film.year,
      posterPath: film.posterPath,
      overview: film.overview,
      voteAverage: film.voteAverage,
      voteCount: film.voteCount,
      genres: film.genres,
      inCatalogue: true,
    });
  }

  if (results.length < 6 && env.TMDB_TOKEN) {
    const live = await tmdbSearch(env, query, 10 - results.length);
    const seen = new Set(results.map((result) => result.id));
    for (const result of live) {
      if (seen.has(result.id)) continue;
      seen.add(result.id);
      results.push(result);
    }
  }

  // A live TMDB result can still be a film the catalogue already knows about.
  const catalogueIds = new Set(catalogue.films.map((film) => film.id));
  for (const result of results) {
    if (catalogueIds.has(result.id)) result.inCatalogue = true;
  }

  const seenTitles = new Set<string>();
  const deduped = results.filter((result) => {
    const key = `${normalise(result.title)}|${result.year ?? ""}`;
    if (seenTitles.has(key)) return false;
    seenTitles.add(key);
    return true;
  });
  deduped.sort((a, b) => resultScore(b, needle) - resultScore(a, needle));

  const payload: SearchResponse = { results: deduped.slice(0, 10), query };
  return json(payload, { headers: { "cache-control": "public, max-age=60" } });
}

function resultScore(result: SearchResult, needle: string): number {
  const title = normalise(result.title);
  let score = 0;
  if (title === needle) score += 220;
  else if (title.startsWith(needle)) score += 130;
  else if (title.includes(needle)) score += 85;
  else score += 12;
  if (result.year && String(result.year) === needle) score += 50;
  score += Math.log1p(result.voteCount ?? 0) * 0.7;
  if (!result.inCatalogue) score -= 4;
  return score;
}

function normalise(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")
    .trim();
}

function searchScore(film: Film, needle: string): number {
  const title = normalise(film.title);
  let score = 0;
  if (title === needle) score += 220;
  else if (title.startsWith(needle)) score += 130;
  else if (title.includes(needle)) score += 85;
  if (film.director && normalise(film.director).includes(needle)) score += 60;
  if (film.cast.some((actor) => normalise(actor).includes(needle))) score += 42;
  if (film.genres.some((genre) => normalise(genre).includes(needle))) score += 20;
  if (film.keywords.some((keyword) => normalise(keyword).includes(needle))) score += 11;
  if (film.year && String(film.year) === needle) score += 50;
  if (!score) return 0;
  return score + Math.log1p(film.voteCount) * 0.7 + Math.log1p(film.popularity) * 0.5;
}

async function handleFilm(env: Env, url: URL, id: number): Promise<Response> {
  if (!Number.isInteger(id) || id <= 0) return error("Film not found.", 404);
  const catalogue = await getCatalogue(env, url.origin);
  const film = catalogue.films.find((item) => item.id === id);
  if (film) {
    const payload: FilmResponse = {
      film,
      providers: catalogue.providers,
      inCatalogue: true,
    };
    return json(payload, { headers: { "cache-control": "public, max-age=3600" } });
  }

  const cached = detailCache.get(id);
  if (cached) {
    return json(cached, { headers: { "cache-control": "public, max-age=3600" } });
  }

  const remote = await fetchTmdbFilm(env, id);
  if (!remote) return error("Film not found.", 404);
  detailCache.set(id, remote);
  if (detailCache.size > DETAIL_CACHE_LIMIT) {
    const oldest = detailCache.keys().next().value;
    if (oldest !== undefined) detailCache.delete(oldest);
  }
  return json(remote, { headers: { "cache-control": "public, max-age=3600" } });
}

async function handleRecommend(request: Request, env: Env, url: URL): Promise<Response> {
  const body = await readJson(request);
  const likes = parseFilmList(body.likes, 240);
  const passes = parseFilmList(body.passes, 240);
  const watchlist = parseIdList(body.watchlist, 400);
  const region =
    typeof body.region === "string" && REGION_SET.has(body.region) ? body.region : "US";
  const recommender = await getRecommender(env, url.origin);
  const payload = recommender.recommend(likes, passes, watchlist, region);
  return json(payload, {
    headers: {
      "cache-control": "no-store",
      "x-matinee-signals": `${payload.taste.loves}/${payload.taste.passes}`,
    },
  });
}

async function handleSimilar(request: Request, env: Env, url: URL): Promise<Response> {
  const body = await readJson(request);
  const film = parseFilm(body.film);
  if (!film) return error("A valid film is required.", 400);
  const limit = clampInt(body.limit, 2, 24, 12);
  const recommender = await getRecommender(env, url.origin);
  return json(recommender.similar(film, limit), {
    headers: { "cache-control": "no-store" },
  });
}

async function handleExplain(request: Request, env: Env, url: URL): Promise<Response> {
  const body = await readJson(request);
  const film = parseFilm(body.film);
  if (!film) return error("A valid film is required.", 400);
  const likes = parseFilmList(body.likes, 240);
  const passes = parseFilmList(body.passes, 240);
  if (!likes.length) {
    return json({ match: 0, reasons: [], because: null });
  }
  const recommender = await getRecommender(env, url.origin);
  return json(recommender.explain(film, likes, passes), {
    headers: { "cache-control": "no-store" },
  });
}

async function handleTaste(request: Request, env: Env, url: URL): Promise<Response> {
  const body = await readJson(request);
  const likes = parseFilmList(body.likes, 240);
  const passes = parseFilmList(body.passes, 240);
  const recommender = await getRecommender(env, url.origin);
  return json(recommender.taste(likes, passes), {
    headers: { "cache-control": "no-store" },
  });
}

/* ------------------------------------------------------------------ */
/* Image proxy                                                         */
/* ------------------------------------------------------------------ */

const IMAGE_PATH = /^\/(w(?:45|92|154|185|300|342|500|780|1280)|original)(\/[A-Za-z0-9._-]+\.(?:jpe?g|png|webp))$/;

/**
 * Serve TMDB artwork from our own origin so a visitor's browser never makes a
 * passive request to a third-party image CDN. The path is strictly validated
 * so this cannot be used as an open proxy or to reach another host.
 */
async function handleImage(url: URL): Promise<Response> {
  const imagePath = url.pathname.slice("/api/img".length);
  const match = IMAGE_PATH.exec(imagePath);
  if (!match) return error("Image not found.", 404);

  const target = `https://image.tmdb.org/t/p/${match[1]}${match[2]}`;
  const cacheKey = new Request(target, { method: "GET" });
  let cache: Cache | null = null;

  try {
    cache = caches.default;
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  } catch {
    cache = null;
  }

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      cf: { cacheEverything: true, cacheTtl: 31_536_000 },
    });
  } catch {
    return error("Image unavailable.", 502);
  }
  if (!upstream.ok) {
    return error("Image not found.", upstream.status === 404 ? 404 : 502);
  }

  const headers = new Headers();
  headers.set("content-type", upstream.headers.get("content-type") ?? "image/jpeg");
  headers.set("cache-control", "public, max-age=31536000, immutable");
  headers.set("cross-origin-resource-policy", "same-origin");
  headers.set("content-security-policy", "default-src 'none'; sandbox");
  headers.set("x-content-type-options", "nosniff");

  const response = new Response(upstream.body, { status: 200, headers });
  if (cache) {
    try {
      await cache.put(cacheKey, response.clone());
    } catch {
      // Caching is best-effort; the image still loads.
    }
  }
  return response;
}

/* ------------------------------------------------------------------ */
/* Accounts                                                            */
/* ------------------------------------------------------------------ */

async function handleSignup(request: Request, env: Env, url: URL): Promise<Response> {
  const db = requireDb(env);
  const limited = await enforceAuthRateLimit(request, db, "signup", 20, 60 * 60);
  if (limited) return limited;

  const body = await readJson(request);
  const email = cleanEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  if (!email) return error("Enter a valid email address.", 400);
  if (password.length < 8 || password.length > 128) {
    return error("Use a password between 8 and 128 characters.", 400);
  }

  const id = crypto.randomUUID();
  const salt = randomToken(16);
  const passwordHash = await makePasswordHash(password, salt);
  const now = new Date().toISOString();

  try {
    await db
      .prepare(
        "INSERT INTO users (id, email, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?, ?)",
      )
      .bind(id, email, passwordHash, salt, now)
      .run();
  } catch (reason) {
    const message = reason instanceof Error ? reason.message : String(reason);
    if (/unique/i.test(message)) {
      // Do not confirm whether an address is registered.
      return error("We couldn't create an account with those details.", 400);
    }
    console.error("signup insert failed");
    return error("Couldn't create your account. Try again in a moment.", 503);
  }

  await importGuest(db, id, body);
  const token = await createSession(db, id);
  const state = await stateForUser(db, { id, email, tokenHash: "" });
  return json(state, {
    headers: { "set-cookie": sessionCookie(token, url) },
  });
}

async function handleLogin(request: Request, env: Env, url: URL): Promise<Response> {
  const db = requireDb(env);
  const limited = await enforceAuthRateLimit(request, db, "login", 30, 15 * 60);
  if (limited) return limited;

  const body = await readJson(request);
  const email = cleanEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) return error("Email or password is incorrect.", 401);

  const user = await db
    .prepare("SELECT id, email, password_hash, password_salt FROM users WHERE email = ?")
    .bind(email)
    .first<{ id: string; email: string; password_hash: string; password_salt: string }>();
  if (!user) {
    // Spend the same work as a real check so a missing address is not obvious from timing.
    await hashPassword(password, DUMMY_SALT, PASSWORD_ITERATIONS);
    return error("Email or password is incorrect.", 401);
  }

  const parsed = parsePasswordHash(user.password_hash);
  const candidate = await hashPassword(password, user.password_salt, parsed.iterations);
  if (!constantTimeEqual(candidate, parsed.hash)) {
    return error("Email or password is incorrect.", 401);
  }

  if (parsed.iterations < PASSWORD_ITERATIONS) {
    // Upgrade old hashes after a successful sign-in without locking anyone out.
    const upgraded = await makePasswordHash(password, user.password_salt);
    await db
      .prepare("UPDATE users SET password_hash = ? WHERE id = ?")
      .bind(upgraded, user.id)
      .run();
  }

  await importGuest(db, user.id, body);
  const token = await createSession(db, user.id);
  const state = await stateForUser(db, {
    id: user.id,
    email: user.email,
    tokenHash: "",
  });
  return json(state, {
    headers: { "set-cookie": sessionCookie(token, url) },
  });
}

async function handleMe(request: Request, env: Env): Promise<Response> {
  const db = requireDb(env);
  const session = await sessionUser(request, db);
  if (!session) {
    return json(
      { user: null, ratings: [], watchlist: [] },
      { headers: { "cache-control": "no-store" } },
    );
  }
  return json(await stateForUser(db, session), {
    headers: { "cache-control": "no-store" },
  });
}

async function handleLogout(request: Request, env: Env, url: URL): Promise<Response> {
  const db = requireDb(env);
  const token = readCookie(request, COOKIE_NAME);
  if (token) {
    const hash = await sha256Hex(token);
    await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(hash).run();
  }
  return json(
    { ok: true },
    { headers: { "set-cookie": clearedSessionCookie(url) } },
  );
}

async function handleDeleteAccount(request: Request, env: Env, url: URL): Promise<Response> {
  const db = requireDb(env);
  const session = await requireSession(request, db);
  if (!session) return error("Sign in to manage your account.", 401);

  const limited = await enforceAuthRateLimit(request, db, "account-delete", 10, 60 * 60);
  if (limited) return limited;

  const body = await readJson(request);
  const password = typeof body.password === "string" ? body.password : "";
  if (!password) return error("Enter your password to delete your account.", 400);

  const user = await db
    .prepare("SELECT password_hash, password_salt FROM users WHERE id = ?")
    .bind(session.id)
    .first<PasswordRow>();
  if (!user) return error("Sign in to manage your account.", 401);

  const parsed = parsePasswordHash(user.password_hash);
  const candidate = await hashPassword(password, user.password_salt, parsed.iterations);
  if (!constantTimeEqual(candidate, parsed.hash)) {
    return error("Email or password is incorrect.", 401);
  }

  await db.batch([
    db.prepare("DELETE FROM ratings WHERE user_id = ?").bind(session.id),
    db.prepare("DELETE FROM watchlist WHERE user_id = ?").bind(session.id),
    db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(session.id),
    db.prepare("DELETE FROM users WHERE id = ?").bind(session.id),
  ]);

  return json(
    { ok: true },
    { headers: { "set-cookie": clearedSessionCookie(url) } },
  );
}

async function handlePutRating(request: Request, env: Env, filmId: number): Promise<Response> {
  const db = requireDb(env);
  const session = await requireSession(request, db);
  if (!session) return error("Sign in to sync your ratings.", 401);

  const body = await readJson(request);
  const film = parseFilm(body.film);
  const value = body.value === 1 ? 1 : body.value === -1 ? -1 : null;
  if (!film || film.id !== filmId || value === null) {
    return error("A valid rating is required.", 400);
  }

  await db
    .prepare(
      `INSERT INTO ratings (user_id, film_id, value, film_json, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, film_id) DO UPDATE SET
         value = excluded.value,
         film_json = excluded.film_json,
         updated_at = excluded.updated_at`,
    )
    .bind(session.id, filmId, value, JSON.stringify(film), new Date().toISOString())
    .run();
  return json({ ok: true });
}

async function handleDeleteRating(request: Request, env: Env, filmId: number): Promise<Response> {
  const db = requireDb(env);
  const session = await requireSession(request, db);
  if (!session) return error("Sign in to sync your ratings.", 401);
  await db
    .prepare("DELETE FROM ratings WHERE user_id = ? AND film_id = ?")
    .bind(session.id, filmId)
    .run();
  return json({ ok: true });
}

async function handleClearRatings(request: Request, env: Env): Promise<Response> {
  const db = requireDb(env);
  const session = await requireSession(request, db);
  if (!session) return error("Sign in to sync your ratings.", 401);
  await db.prepare("DELETE FROM ratings WHERE user_id = ?").bind(session.id).run();
  return json({ ok: true });
}

async function handlePutWatchlist(request: Request, env: Env, filmId: number): Promise<Response> {
  const db = requireDb(env);
  const session = await requireSession(request, db);
  if (!session) return error("Sign in to sync your watchlist.", 401);

  const body = await readJson(request);
  const film = parseFilm(body.film);
  if (!film || film.id !== filmId) return error("A valid film is required.", 400);

  await db
    .prepare(
      `INSERT INTO watchlist (user_id, film_id, film_json, created_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, film_id) DO NOTHING`,
    )
    .bind(session.id, filmId, JSON.stringify(film), new Date().toISOString())
    .run();
  return json({ ok: true });
}

async function handleDeleteWatchlist(
  request: Request,
  env: Env,
  filmId: number,
): Promise<Response> {
  const db = requireDb(env);
  const session = await requireSession(request, db);
  if (!session) return error("Sign in to sync your watchlist.", 401);
  await db
    .prepare("DELETE FROM watchlist WHERE user_id = ? AND film_id = ?")
    .bind(session.id, filmId)
    .run();
  return json({ ok: true });
}

function requireDb(env: Env): D1Database {
  if (!env.DB) throw new Error("D1 binding is not configured");
  return env.DB;
}

async function sessionUser(request: Request, db: D1Database): Promise<SessionUser | null> {
  const token = readCookie(request, COOKIE_NAME);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT s.user_id, s.expires_at, u.email
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`,
    )
    .bind(tokenHash)
    .first<SessionRow>();
  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) {
    await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }
  return { id: row.user_id, email: row.email, tokenHash };
}

async function requireSession(request: Request, db: D1Database): Promise<SessionUser | null> {
  return sessionUser(request, db);
}

async function stateForUser(db: D1Database, session: SessionUser): Promise<ServerState> {
  const [ratingRows, watchlistRows] = await Promise.all([
    db
      .prepare(
        "SELECT film_json, value FROM ratings WHERE user_id = ? ORDER BY updated_at DESC",
      )
      .bind(session.id)
      .all<RatingRow>(),
    db
      .prepare("SELECT film_json FROM watchlist WHERE user_id = ? ORDER BY created_at DESC")
      .bind(session.id)
      .all<WatchlistRow>(),
  ]);

  const ratings: ServerRating[] = [];
  for (const row of ratingRows.results) {
    const film = parseStoredFilm(row.film_json);
    if (!film) continue;
    const value = row.value === 1 ? 1 : row.value === -1 ? -1 : null;
    if (value === null) continue;
    ratings.push({ film, value });
  }

  const watchlist: Film[] = [];
  for (const row of watchlistRows.results) {
    const film = parseStoredFilm(row.film_json);
    if (film) watchlist.push(film);
  }

  return {
    user: { id: session.id, email: session.email },
    ratings,
    watchlist,
  };
}

function parseStoredFilm(json: string): Film | null {
  try {
    return parseFilm(JSON.parse(json));
  } catch {
    return null;
  }
}

async function importGuest(db: D1Database, userId: string, body: Record<string, unknown>): Promise<void> {
  const guest = body.guest;
  if (!guest || typeof guest !== "object") return;
  const record = guest as GuestBody & Record<string, unknown>;
  const now = new Date().toISOString();
  const statements: D1PreparedStatement[] = [];
  const seenRatings = new Set<number>();

  if (Array.isArray(record.ratings)) {
    for (const entry of record.ratings.slice(0, 500)) {
      if (!entry || typeof entry !== "object") continue;
      const valueRecord = entry as Record<string, unknown>;
      const film = parseFilm(valueRecord.film);
      const value =
        valueRecord.value === 1 ? 1 : valueRecord.value === -1 ? -1 : null;
      if (!film || value === null || seenRatings.has(film.id)) continue;
      seenRatings.add(film.id);
      statements.push(
        db
          .prepare(
            `INSERT INTO ratings (user_id, film_id, value, film_json, updated_at)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(user_id, film_id) DO NOTHING`,
          )
          .bind(userId, film.id, value, JSON.stringify(film), now),
      );
    }
  }

  const seenWatchlist = new Set<number>();
  if (Array.isArray(record.watchlist)) {
    for (const entry of record.watchlist.slice(0, 500)) {
      const film = parseFilm(entry);
      if (!film || seenWatchlist.has(film.id)) continue;
      seenWatchlist.add(film.id);
      statements.push(
        db
          .prepare(
            `INSERT INTO watchlist (user_id, film_id, film_json, created_at)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(user_id, film_id) DO NOTHING`,
          )
          .bind(userId, film.id, JSON.stringify(film), now),
      );
    }
  }

  for (let index = 0; index < statements.length; index += 60) {
    await db.batch(statements.slice(index, index + 60));
  }
}

/* ------------------------------------------------------------------ */
/* Password and session helpers                                        */
/* ------------------------------------------------------------------ */

function cleanEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length < 5 || email.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

async function hashPassword(
  password: string,
  salt: string,
  iterations = PASSWORD_ITERATIONS,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: new TextEncoder().encode(salt),
      iterations,
      hash: "SHA-256",
    },
    key,
    256,
  );
  return bytesToHex(new Uint8Array(bits));
}

function parsePasswordHash(stored: string): { hash: string; iterations: number } {
  const match = /^pbkdf2-sha256\$(\d+)\$([0-9a-f]{64})$/.exec(stored);
  if (match) {
    return { hash: match[2], iterations: Number(match[1]) };
  }
  // Accounts created before versioned hashes used 60,000 iterations and stored raw hex.
  return { hash: stored, iterations: LEGACY_PASSWORD_ITERATIONS };
}

async function makePasswordHash(password: string, salt: string): Promise<string> {
  const hash = await hashPassword(password, salt, PASSWORD_ITERATIONS);
  return `${PASSWORD_PREFIX}$${PASSWORD_ITERATIONS}$${hash}`;
}

async function enforceAuthRateLimit(
  request: Request,
  db: D1Database,
  scope: string,
  limit: number,
  windowSeconds: number,
): Promise<Response | null> {
  const key = `${scope}:${clientAddress(request)}`;
  const now = Date.now();
  const row = await db
    .prepare("SELECT count, reset_at FROM auth_attempts WHERE key = ?")
    .bind(key)
    .first<AuthAttemptRow>();
  const resetAt = row ? Date.parse(row.reset_at) : 0;

  if (row && resetAt > now) {
    if (row.count >= limit) {
      const retryAfter = Math.max(1, Math.ceil((resetAt - now) / 1000));
      return json(
        { error: "Too many attempts. Try again later." },
        { status: 429, headers: { "retry-after": String(retryAfter) } },
      );
    }
    await db
      .prepare("UPDATE auth_attempts SET count = count + 1 WHERE key = ?")
      .bind(key)
      .run();
    return null;
  }

  await db.batch([
    db
      .prepare(
        `INSERT INTO auth_attempts (key, count, reset_at) VALUES (?, 1, ?)
         ON CONFLICT(key) DO UPDATE SET count = 1, reset_at = excluded.reset_at`,
      )
      .bind(key, new Date(now + windowSeconds * 1000).toISOString()),
    // Keep the rate-limit table from growing forever with expired buckets.
    db
      .prepare("DELETE FROM auth_attempts WHERE reset_at < ?")
      .bind(new Date(now).toISOString()),
  ]);
  return null;
}

function clientAddress(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

async function createSession(db: D1Database, userId: string): Promise<string> {
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  await db
    .prepare(
      "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
    )
    .bind(
      tokenHash,
      userId,
      new Date(now).toISOString(),
      new Date(now + SESSION_SECONDS * 1000).toISOString(),
    )
    .run();
  return token;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return bytesToHex(new Uint8Array(digest));
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) {
    diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return diff === 0;
}

function randomToken(bytes: number): string {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  return base64Url(buffer);
}

function bytesToHex(bytes: Uint8Array): string {
  let output = "";
  for (const byte of bytes) output += byte.toString(16).padStart(2, "0");
  return output;
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function sessionCookie(token: string, url: URL): string {
  const secure = url.protocol === "https:" ? "; Secure" : "";
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_SECONDS}${secure}`;
}

function clearedSessionCookie(url: URL): string {
  const secure = url.protocol === "https:" ? "; Secure" : "";
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() !== name) continue;
    return part.slice(index + 1).trim();
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* TMDB fallback                                                       */
/* ------------------------------------------------------------------ */

interface TmdbSearchMovie {
  id: number;
  title: string;
  release_date?: string;
  poster_path?: string | null;
  overview?: string;
  vote_average?: number;
  vote_count?: number;
  genre_ids?: number[];
  popularity?: number;
}

interface TmdbProvider {
  provider_id: number;
  provider_name: string;
  logo_path?: string | null;
}

interface TmdbWatchRegion {
  flatrate?: TmdbProvider[];
  rent?: TmdbProvider[];
  buy?: TmdbProvider[];
}

interface TmdbMovieDetail extends TmdbSearchMovie {
  runtime?: number;
  tagline?: string;
  genres?: { id: number; name: string }[];
  keywords?: { keywords?: { id: number; name: string }[] };
  credits?: {
    cast?: { name: string }[];
    crew?: { job?: string; name: string }[];
  };
  videos?: {
    results?: { key: string; site: string; type: string; official?: boolean }[];
  };
  backdrop_path?: string | null;
  original_language?: string;
  "watch/providers"?: {
    results?: Record<string, TmdbWatchRegion>;
  };
}

async function tmdbJson<T>(
  env: Env,
  path: string,
  params: Record<string, string>,
): Promise<T | null> {
  if (!env.TMDB_TOKEN) return null;
  try {
    const url = new URL(`https://api.themoviedb.org/3${path}`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    const response = await fetch(url, {
      headers: {
        authorization: `Bearer ${env.TMDB_TOKEN}`,
        accept: "application/json",
      },
    });
    if (!response.ok) {
      console.error("tmdb request failed", path, response.status);
      return null;
    }
    return (await response.json()) as T;
  } catch {
    console.error("tmdb request threw", path);
    return null;
  }
}

async function tmdbSearch(env: Env, query: string, limit: number): Promise<SearchResult[]> {
  const payload = await tmdbJson<{ results?: TmdbSearchMovie[] }>(env, "/search/movie", {
    query,
    include_adult: "false",
    language: "en-US",
    page: "1",
  });
  if (!payload?.results) return [];
  return payload.results.slice(0, Math.max(1, limit)).map((movie) => ({
    id: movie.id,
    title: movie.title,
    year: movie.release_date ? Number(movie.release_date.slice(0, 4)) || null : null,
    posterPath: movie.poster_path ?? null,
    overview: movie.overview ?? "",
    voteAverage: movie.vote_average ?? 0,
    voteCount: movie.vote_count ?? 0,
    genres: (movie.genre_ids ?? []).map((id) => TMDB_GENRES[id]).filter(Boolean),
    inCatalogue: false,
  }));
}

async function fetchTmdbFilm(env: Env, id: number): Promise<FilmResponse | null> {
  const detail = await tmdbJson<TmdbMovieDetail>(env, `/movie/${id}`, {
    append_to_response: "keywords,credits,watch/providers,videos",
    language: "en-US",
  });
  if (!detail || !detail.id || !detail.title) return null;

  const providers: Record<number, Provider> = {};
  const watch: Record<string, WatchEntry> = {};
  const regions = detail["watch/providers"]?.results ?? {};
  for (const [region, entry] of Object.entries(regions)) {
    if (!REGION_SET.has(region) || !entry) continue;
    const output: WatchEntry = {};
    for (const kind of ["flatrate", "rent", "buy"] as const) {
      const list = entry[kind];
      if (!Array.isArray(list)) continue;
      const ids: number[] = [];
      for (const provider of list) {
        if (!Number.isInteger(provider.provider_id) || !provider.provider_name) continue;
        providers[provider.provider_id] = {
          n: provider.provider_name,
          l: provider.logo_path ?? null,
        };
        if (!ids.includes(provider.provider_id)) ids.push(provider.provider_id);
      }
      if (ids.length) {
        if (kind === "flatrate") output.f = ids;
        else if (kind === "rent") output.r = ids;
        else output.b = ids;
      }
    }
    if (output.f || output.r || output.b) watch[region] = output;
  }

  const videos = detail.videos?.results ?? [];
  const trailer =
    videos.find((video) => video.site === "YouTube" && video.type === "Trailer" && video.official) ??
    videos.find((video) => video.site === "YouTube" && video.type === "Trailer") ??
    videos.find((video) => video.site === "YouTube" && video.type === "Teaser") ??
    null;

  const releaseDate = detail.release_date ?? "";
  const year = releaseDate ? Number(releaseDate.slice(0, 4)) || null : null;
  const director = detail.credits?.crew?.find((person) => person.job === "Director")?.name ?? null;

  const film: Film = {
    id: detail.id,
    title: detail.title,
    year,
    releaseDate: /^\d{4}-\d{2}-\d{2}$/.test(releaseDate) ? releaseDate : "",
    runtime: detail.runtime ?? 0,
    overview: detail.overview ?? "",
    tagline: detail.tagline ?? "",
    genres: (detail.genres?.map((genre) => genre.name) ?? (detail.genre_ids ?? []).map((genreId) => TMDB_GENRES[genreId])).filter(Boolean),
    keywords: (detail.keywords?.keywords ?? []).map((keyword) => keyword.name),
    director,
    cast: (detail.credits?.cast ?? []).slice(0, 10).map((person) => person.name),
    language: detail.original_language ?? "en",
    voteAverage: detail.vote_average ?? 0,
    voteCount: detail.vote_count ?? 0,
    popularity: detail.popularity ?? 0,
    posterPath: detail.poster_path ?? null,
    backdropPath: detail.backdrop_path ?? null,
    trailerKey: trailer?.key ?? null,
    watch,
  };

  return { film, providers, inCatalogue: false };
}

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

async function readJson(request: Request): Promise<Record<string, unknown>> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    throw new HttpError("Request body is too large.", 413);
  }

  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
    throw new HttpError("Request body is too large.", 413);
  }
  if (!text) return {};

  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw new HttpError("Request body must be valid JSON.", 400);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new HttpError("Request body must be a JSON object.", 400);
  }
  return parsed as Record<string, unknown>;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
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

function error(message: string, status: number): Response {
  return json({ error: message }, { status });
}
