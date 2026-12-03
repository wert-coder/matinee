import type {
  Because,
  Catalogue,
  ExplainResponse,
  Film,
  Pick,
  RecommendationResponse,
  RecommendationRow,
  Signal,
  SimilarResponse,
  TasteProfile,
} from "./types";

const STOP_KEYWORDS = new Set([
  "based on novel or book",
  "based on young adult novel",
  "based on comic",
  "based on comic book",
  "based on video game",
  "based on tv series",
  "sequel",
  "prequel",
  "remake",
  "reboot",
  "aftercreditsstinger",
  "duringcreditsstinger",
  "woman director",
  "independent film",
  "short film",
  "movie",
  "film",
  "3d",
  "imax",
]);

const TOKEN_WEIGHTS: Record<string, number> = {
  g: 1,
  k: 1.2,
  d: 1.8,
  a: 0.85,
  y: 0.6,
  l: 0.5,
  r: 0.35,
};

const RUNTIME_LABELS: Record<string, string> = {
  short: "quick, punchy watch",
  standard: "comfortable runtime",
  long: "long, immersive watch",
  epic: "full-evening epic",
};

const LANGUAGE_NAMES: Record<string, string> = {
  en: "English",
  ja: "Japanese",
  ko: "Korean",
  fr: "French",
  it: "Italian",
  es: "Spanish",
  de: "German",
  zh: "Chinese",
  cn: "Chinese",
  hi: "Hindi",
  sv: "Swedish",
  da: "Danish",
  no: "Norwegian",
  nb: "Norwegian",
  fi: "Finnish",
  nl: "Dutch",
  pl: "Polish",
  ru: "Russian",
  tr: "Turkish",
  ar: "Arabic",
  fa: "Persian",
  he: "Hebrew",
  pt: "Portuguese",
  th: "Thai",
  id: "Indonesian",
  ms: "Malay",
  cs: "Czech",
  hu: "Hungarian",
  ro: "Romanian",
  el: "Greek",
  uk: "Ukrainian",
  vi: "Vietnamese",
  tl: "Filipino",
  bn: "Bengali",
  ta: "Tamil",
  te: "Telugu",
  ml: "Malayalam",
  kn: "Kannada",
  mr: "Marathi",
  pa: "Punjabi",
};

interface Feature {
  film: Film;
  vec: Map<string, number>;
  norm: number;
}

interface Profile {
  vec: Map<string, number>;
  top: { token: string; weight: number }[];
}

interface Scored {
  feature: Feature;
  cosine: number;
  quality: number;
  fresh: number;
  pop: number;
  score: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round(value: number, digits = 3): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function isEnglish(language: string): boolean {
  return language === "en" || language === "";
}

function languageName(code: string): string {
  return LANGUAGE_NAMES[code] ?? code.toUpperCase();
}

function runtimeBucket(minutes: number): string {
  if (minutes <= 0) return "";
  if (minutes < 90) return "short";
  if (minutes <= 120) return "standard";
  if (minutes <= 150) return "long";
  return "epic";
}

function tokensFor(film: Film): string[] {
  const tokens = new Set<string>();
  for (const genre of film.genres.slice(0, 8)) tokens.add(`g:${genre}`);
  for (const keyword of film.keywords.slice(0, 30)) {
    const clean = keyword.trim().toLowerCase();
    if (!clean || STOP_KEYWORDS.has(clean)) continue;
    tokens.add(`k:${clean}`);
  }
  if (film.director) tokens.add(`d:${film.director}`);
  for (const actor of film.cast.slice(0, 4)) tokens.add(`a:${actor}`);
  if (film.year) tokens.add(`y:${Math.floor(film.year / 10) * 10}`);
  if (film.language) tokens.add(`l:${film.language}`);
  const bucket = runtimeBucket(film.runtime);
  if (bucket) tokens.add(`r:${bucket}`);
  return [...tokens];
}

function tokenWeight(token: string): number {
  return TOKEN_WEIGHTS[token[0]] ?? 1;
}

function tokenLabel(token: string): string {
  const value = token.slice(2);
  switch (token[0]) {
    case "g":
      return value;
    case "k":
      return value;
    case "d":
      return value;
    case "a":
      return value;
    case "y":
      return `${value}s`;
    case "l":
      return languageName(value);
    case "r":
      return RUNTIME_LABELS[value] ?? value;
    default:
      return value;
  }
}

function titleCase(value: string): string {
  return value
    .split(" ")
    .map((word) => (word.length > 2 ? word[0].toUpperCase() + word.slice(1) : word))
    .join(" ");
}

const REASON_ORDER: Record<string, number> = {
  d: 0,
  g: 1,
  a: 2,
  k: 3,
  l: 4,
  y: 5,
  r: 6,
};

function tokenRank(token: string): number {
  return REASON_ORDER[token[0]] ?? 9;
}

function tokenPhrase(token: string): string {
  const value = token.slice(2);
  switch (token[0]) {
    case "d":
      return `Another film from director ${value}.`;
    case "g":
      return `${value} is one of your core genres.`;
    case "a":
      return `${value} is a face you keep coming back to.`;
    case "k":
      return `${titleCase(value)} is a thread you keep following.`;
    case "y":
      return `You keep landing in the ${value}s.`;
    case "l":
      return value === "en" ? "" : `${languageName(value)} cinema keeps pulling you back.`;
    case "r":
      return "";
    default:
      return "";
  }
}

function cosine(a: Feature, b: Feature): number {
  if (a.norm <= 1e-9 || b.norm <= 1e-9) return 0;
  const [small, large] = a.vec.size <= b.vec.size ? [a.vec, b.vec] : [b.vec, a.vec];
  let dot = 0;
  for (const [token, weight] of small) {
    const other = large.get(token);
    if (other) dot += weight * other;
  }
  return dot / (a.norm * b.norm);
}

function cosineProfile(feature: Feature, profile: Profile): number {
  if (feature.norm <= 1e-9 || !profile.vec.size) return 0;
  let dot = 0;
  for (const [token, weight] of feature.vec) {
    const value = profile.vec.get(token);
    if (value) dot += weight * value;
  }
  return dot / feature.norm;
}

function qualityScore(film: Film): number {
  const prior = 6.65;
  const weight = 360;
  const bayes =
    (film.voteCount * film.voteAverage + weight * prior) / (film.voteCount + weight);
  return clamp((bayes - 5.7) / 3.4, 0, 1);
}

function isEstablished(film: Film): boolean {
  if (film.voteCount >= 500) return true;
  return (film.year ?? 0) >= new Date().getUTCFullYear() - 1 && film.voteCount >= 250;
}

function confidenceScore(film: Film): number {
  return clamp(Math.log1p(film.voteCount) / Math.log1p(5_000), 0, 1);
}

function freshnessScore(film: Film): number {
  const time = film.releaseDate
    ? Date.parse(`${film.releaseDate}T00:00:00Z`)
    : film.year
      ? Date.UTC(film.year, 6, 1)
      : NaN;
  if (!Number.isFinite(time)) return 0.25;
  const days = (Date.now() - time) / 86_400_000;
  if (days < 0) return 0.88;
  return clamp(1 - days / 3_650, 0.08, 1);
}

function countSignals(films: Film[], values: (film: Film) => string[]): Signal[] {
  const counts = new Map<string, number>();
  for (const film of films) {
    for (const value of values(film)) {
      const clean = value.trim();
      if (!clean) continue;
      counts.set(clean, (counts.get(clean) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function tastePayload(likes: Film[], passes: Film[]): TasteProfile {
  return {
    count: likes.length + passes.length,
    loves: likes.length,
    passes: passes.length,
    genres: countSignals(likes, (film) => film.genres).slice(0, 8),
    keywords: countSignals(
      likes,
      (film) =>
        film.keywords
          .map((keyword) => keyword.trim().toLowerCase())
          .filter((keyword) => keyword && !STOP_KEYWORDS.has(keyword)),
    ).slice(0, 12),
    directors: countSignals(likes, (film) => (film.director ? [film.director] : [])).slice(0, 8),
    decades: countSignals(
      likes,
      (film) => (film.year ? [String(Math.floor(film.year / 10) * 10)] : []),
    ).slice(0, 6),
    updatedAt: new Date().toISOString(),
  };
}

export class Recommender {
  private readonly films: Film[];
  private readonly byId = new Map<number, Film>();
  private readonly features: Feature[];
  private readonly indexById = new Map<number, number>();
  private readonly idf = new Map<string, number>();
  private readonly maxPopularity: number;
  private readonly external = new Map<number, Feature>();

  constructor(catalogue: Catalogue) {
    this.films = catalogue.films.filter((film) => film && Number.isInteger(film.id));
    this.features = new Array(this.films.length);

    const documentFrequency = new Map<string, number>();
    for (let index = 0; index < this.films.length; index += 1) {
      const film = this.films[index];
      this.byId.set(film.id, film);
      this.indexById.set(film.id, index);
      const tokens = tokensFor(film);
      for (const token of tokens) {
        documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
      }
    }

    const total = Math.max(1, this.films.length);
    for (const [token, frequency] of documentFrequency) {
      this.idf.set(token, Math.log((total + 1) / (frequency + 1)) + 1);
    }

    let popular = 1;
    for (const film of this.films) popular = Math.max(popular, film.popularity);
    this.maxPopularity = popular;

    for (let index = 0; index < this.films.length; index += 1) {
      this.features[index] = this.featureFor(this.films[index]);
    }
  }

  private idfFor(token: string): number {
    return this.idf.get(token) ?? Math.log(this.films.length + 2);
  }

  private featureFor(film: Film): Feature {
    const index = this.indexById.get(film.id);
    if (index !== undefined && this.features[index]) return this.features[index];

    const known = this.external.get(film.id);
    if (known) return known;

    const vec = new Map<string, number>();
    let squares = 0;
    for (const token of tokensFor(film)) {
      const weight = tokenWeight(token) * this.idfFor(token);
      vec.set(token, weight);
      squares += weight * weight;
    }
    const feature: Feature = { film, vec, norm: Math.sqrt(squares) };
    this.external.set(film.id, feature);
    return feature;
  }

  private profileFor(likes: Film[], passes: Film[]): Profile {
    const vec = new Map<string, number>();
    for (const film of likes) {
      const feature = this.featureFor(film);
      for (const [token, weight] of feature.vec) {
        vec.set(token, (vec.get(token) ?? 0) + weight);
      }
    }
    for (const film of passes) {
      const feature = this.featureFor(film);
      for (const [token, weight] of feature.vec) {
        vec.set(token, (vec.get(token) ?? 0) - weight * 0.42);
      }
    }

    let squares = 0;
    for (const [token, weight] of [...vec]) {
      if (weight <= 1e-6) vec.delete(token);
      else squares += weight * weight;
    }
    const norm = Math.sqrt(squares);
    if (norm <= 1e-9) return { vec: new Map(), top: [] };
    for (const [token, weight] of vec) vec.set(token, weight / norm);
    const top = [...vec.entries()]
      .map(([token, weight]) => ({ token, weight }))
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 160);
    return { vec, top };
  }

  private popularity(film: Film): number {
    return clamp(Math.log1p(film.popularity) / Math.log1p(this.maxPopularity), 0, 1);
  }

  private score(
    feature: Feature,
    profile: Profile | null,
  ): Scored {
    const film = feature.film;
    const cosineValue = profile ? cosineProfile(feature, profile) : 0;
    const quality = qualityScore(film);
    const fresh = freshnessScore(film);
    const pop = this.popularity(film);
    const score = profile
      ? 0.7 * cosineValue + 0.14 * quality + 0.1 * fresh + 0.06 * pop
      : 0.44 * quality + 0.32 * fresh + 0.24 * pop;
    return { feature, cosine: cosineValue, quality, fresh, pop, score };
  }

  private match(scored: Scored, hasProfile: boolean, seedCosine?: number): number {
    if (hasProfile) {
      const signal = Math.max(scored.cosine, (seedCosine ?? 0) * 0.9);
      const qualityNudge = (scored.quality - 0.5) * 4;
      return Math.round(clamp(48 + signal * 190 + qualityNudge, 45, 98));
    }
    return Math.round(clamp(69 + scored.quality * 17 + scored.fresh * 10 + scored.pop * 5, 64, 98));
  }

  private topShared(feature: Feature, profile: Profile, limit = 3): string[] {
    return profile.top
      .filter(({ token }) => feature.vec.has(token))
      .slice(0, limit)
      .map(({ token }) => tokenLabel(token));
  }

  private becauseFor(feature: Feature, seeds: Feature[], fallback: boolean): Because | null {
    if (!seeds.length) return null;
    let best: Feature | null = null;
    let bestSimilarity = -1;
    for (const seed of seeds) {
      if (seed.film.id === feature.film.id) continue;
      const similarity = cosine(feature, seed);
      if (similarity > bestSimilarity) {
        bestSimilarity = similarity;
        best = seed;
      }
    }
    if (!best) return null;
    if (!fallback && bestSimilarity < 0.035) return null;

    let sharedToken = "";
    let sharedRank = Number.POSITIVE_INFINITY;
    let sharedWeight = 0;
    for (const [token, weight] of feature.vec) {
      if (!best.vec.has(token)) continue;
      if (!tokenPhrase(token)) continue;
      const rank = tokenRank(token);
      if (rank < sharedRank || (rank === sharedRank && weight > sharedWeight)) {
        sharedRank = rank;
        sharedWeight = weight;
        sharedToken = token;
      }
    }
    const phrase = sharedToken ? tokenPhrase(sharedToken) : "";
    const reason = phrase || `Close to the shape of ${best.film.title}.`;
    return { id: best.film.id, title: best.film.title, reason };
  }

  private toPick(
    scored: Scored,
    hasProfile: boolean,
    profile: Profile | null,
    seeds: Feature[],
    seedCosine?: number,
    forceBecause?: Feature,
  ): Pick {
    const because = forceBecause
      ? this.becauseFor(scored.feature, [forceBecause], true)
      : profile
        ? this.becauseFor(scored.feature, seeds, false)
        : null;
    return {
      id: scored.feature.film.id,
      score: round(scored.score, 4),
      match: this.match(scored, hasProfile, seedCosine),
      because,
      signals: profile ? this.topShared(scored.feature, profile) : [],
    };
  }

  private selectRow(
    ranked: Scored[],
    count: number,
    used: Set<number>,
    options: { directors?: boolean; directorLimit?: number } = {},
  ): Scored[] {
    const picked: Scored[] = [];
    const localDirectors = new Map<string, number>();
    const limit = Math.max(1, options.directorLimit ?? 1);

    const take = (limitDirectors: boolean) => {
      for (const scored of ranked) {
        if (picked.length >= count) return;
        const film = scored.feature.film;
        if (used.has(film.id)) continue;
        if (
          limitDirectors &&
          film.director &&
          (localDirectors.get(film.director) ?? 0) >= limit
        ) {
          continue;
        }
        picked.push(scored);
        used.add(film.id);
        if (film.director) {
          localDirectors.set(film.director, (localDirectors.get(film.director) ?? 0) + 1);
        }
      }
    };

    take(options.directors !== false);
    if (picked.length < count) take(false);
    return picked;
  }

  private starters(exclude: Set<number>): number[] {
    const ranked = this.features
      .filter((feature) => !exclude.has(feature.film.id))
      .filter((feature) => {
        const film = feature.film;
        return (film.year ?? 0) >= 2000 && film.voteCount >= 2_500;
      })
      .map((feature) => {
        const base = this.score(feature, null);
        const recognition = 0.62 * this.popularity(feature.film) + 0.38 * base.quality;
        return { ...base, score: recognition };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 260);
    const picked: number[] = [];
    const genres = new Set<string>();
    for (const scored of ranked) {
      const primary = scored.feature.film.genres[0];
      if (primary && genres.has(primary)) continue;
      picked.push(scored.feature.film.id);
      if (primary) genres.add(primary);
      if (picked.length >= 12) break;
    }
    for (const scored of ranked) {
      if (picked.includes(scored.feature.film.id)) continue;
      picked.push(scored.feature.film.id);
      if (picked.length >= 16) break;
    }
    return picked;
  }

  recommend(likes: Film[], passes: Film[], watchlist: number[], region: string): RecommendationResponse {
    void region;
    const rated = new Set<number>();
    for (const film of [...likes, ...passes]) rated.add(film.id);
    const saved = new Set(watchlist);
    const eligible = this.features.filter(
      (feature) => !rated.has(feature.film.id) && !saved.has(feature.film.id),
    );

    const profile = likes.length ? this.profileFor(likes, passes) : null;
    const hasProfile = Boolean(profile && profile.vec.size);
    const activeProfile = hasProfile ? profile : null;
    const ordered = eligible
      .map((feature) => this.score(feature, activeProfile))
      .sort((a, b) => b.score - a.score);

    const seedFeatures = likes.map((film) => this.featureFor(film));
    const used = new Set<number>();
    const rows: RecommendationRow[] = [];
    const currentYear = new Date().getUTCFullYear();

    const heroScored = hasProfile
      ? ordered.find((scored) => scored.cosine >= 0.045 && isEstablished(scored.feature.film)) ??
        ordered[0]
      : ordered[0];
    const heroSeedCosine = heroScored
      ? Math.max(0, ...seedFeatures.map((seed) => cosine(heroScored.feature, seed)))
      : 0;
    const hero = heroScored
      ? this.toPick(heroScored, hasProfile, activeProfile, seedFeatures, heroSeedCosine)
      : null;
    if (hero) used.add(hero.id);

    if (!hasProfile) {
      const popular = eligible
        .map((feature) => {
          const base = this.score(feature, null);
          return {
            ...base,
            score: 0.45 * base.quality + 0.2 * base.fresh + 0.35 * base.pop,
          };
        })
        .sort((a, b) => b.score - a.score);
      const popularPicks = this.selectRow(popular, 12, used).map((scored) =>
        this.toPick(scored, false, null, []),
      );
      if (popularPicks.length >= 2) {
        rows.push({
          key: "popular",
          title: "Popular right now",
          subtitle: "The films people are actually watching this week.",
          picks: popularPicks,
        });
      }

      const fresh = eligible
        .filter((feature) => (feature.film.year ?? 0) >= currentYear - 1)
        .map((feature) => {
          const base = this.score(feature, null);
          return {
            ...base,
            score: 0.55 * base.quality + 0.3 * base.fresh + 0.15 * base.pop,
          };
        })
        .sort((a, b) => b.score - a.score);
      const freshPicks = this.selectRow(fresh, 10, used).map((scored) =>
        this.toPick(scored, false, null, []),
      );
      if (freshPicks.length >= 2) {
        rows.push({
          key: "new",
          title: "New and worth your night",
          subtitle: "Fresh releases with the strongest reviews.",
          picks: freshPicks,
        });
      }

      const acclaimed = eligible
        .filter((feature) => feature.film.voteCount >= 500)
        .map((feature) => {
          const base = this.score(feature, null);
          return {
            ...base,
            score: 0.78 * base.quality + 0.12 * base.fresh + 0.1 * base.pop,
          };
        })
        .sort((a, b) => b.score - a.score);
      const acclaimedPicks = this.selectRow(acclaimed, 10, used).map((scored) =>
        this.toPick(scored, false, null, []),
      );
      if (acclaimedPicks.length >= 2) {
        rows.push({
          key: "acclaimed",
          title: "The modern canon",
          subtitle: "Recent classics that have already earned their reputation.",
          picks: acclaimedPicks,
        });
      }

      const world = eligible
        .filter((feature) => !isEnglish(feature.film.language))
        .map((feature) => {
          const base = this.score(feature, null);
          return {
            ...base,
            score: 0.6 * base.quality + 0.2 * base.fresh + 0.2 * base.pop,
          };
        })
        .sort((a, b) => b.score - a.score);
      const worldPicks = this.selectRow(world, 10, used).map((scored) =>
        this.toPick(scored, false, null, []),
      );
      if (worldPicks.length >= 2) {
        rows.push({
          key: "world",
          title: "Beyond English",
          subtitle: "Subtitled films that don't need a passport.",
          picks: worldPicks,
        });
      }

      return {
        taste: tastePayload(likes, passes),
        hero,
        rows,
        starters: this.starters(new Set([...rated, ...saved, ...used])),
        generatedAt: new Date().toISOString(),
      };
    }

    for (const seed of seedFeatures.slice(0, 2)) {
      const rankedSeed = eligible
        .map((feature) => {
          const base = this.score(feature, activeProfile);
          const seedCosine = cosine(feature, seed);
          return {
            ...base,
            score:
            0.62 * seedCosine +
            0.1 * base.cosine +
            0.12 * base.quality +
            0.06 * base.fresh +
            0.1 * confidenceScore(base.feature.film),
          };
        })
        .filter((scored) => cosine(scored.feature, seed) >= 0.05)
        .filter((scored) => isEstablished(scored.feature.film))
        .sort((a, b) => b.score - a.score);
      const picked = this.selectRow(rankedSeed, 9, used, { directorLimit: 2 });
      const picks = picked.map((scored) =>
        this.toPick(
          scored,
          true,
          activeProfile,
          seedFeatures,
          cosine(scored.feature, seed),
          seed,
        ),
      );
      if (picks.length >= 2) {
        rows.push({
          key: `because-${seed.film.id}`,
          title: `More like ${seed.film.title}`,
          subtitle: "Following the strongest thread you've given it.",
          picks,
        });
      }
    }

    const forYouPicks = this.selectRow(
      ordered.filter((scored) => scored.cosine >= 0.08 && isEstablished(scored.feature.film)),
      9,
      used,
    ).map((scored) =>
      this.toPick(scored, true, activeProfile, seedFeatures),
    );
    if (forYouPicks.length >= 2) {
      rows.push({
        key: "for-you",
        title: "Tonight, in your lane",
        subtitle: "The closest matches across the whole catalogue.",
        picks: forYouPicks,
      });
    }

    const newRanked = eligible
      .filter((feature) => (feature.film.year ?? 0) >= currentYear - 1)
      .map((feature) => {
        const base = this.score(feature, activeProfile);
        return {
          ...base,
          score: 0.58 * base.cosine + 0.18 * base.quality + 0.18 * base.fresh + 0.06 * base.pop,
        };
      })
      .filter((scored) => scored.cosine >= 0.05 && isEstablished(scored.feature.film))
      .sort((a, b) => b.score - a.score);
    const newPicks = this.selectRow(newRanked, 10, used).map((scored) =>
      this.toPick(scored, true, activeProfile, seedFeatures),
    );
    if (newPicks.length >= 2) {
      rows.push({
        key: "new",
        title: "New, and close to you",
        subtitle: "Recent releases that share your signals.",
        picks: newPicks,
      });
    }

    const worldRanked = eligible
      .filter((feature) => !isEnglish(feature.film.language) && isEstablished(feature.film))
      .map((feature) => {
        const base = this.score(feature, activeProfile);
        return {
          ...base,
          score: 0.68 * base.cosine + 0.14 * base.quality + 0.1 * base.fresh + 0.08 * base.pop,
        };
      })
      .filter((scored) => scored.cosine >= 0.05 && isEstablished(scored.feature.film))
      .sort((a, b) => b.score - a.score);
    const worldPicks = this.selectRow(worldRanked, 10, used).map((scored) =>
      this.toPick(scored, true, activeProfile, seedFeatures),
    );
    if (worldPicks.length >= 2) {
      rows.push({
        key: "world",
        title: "Beyond English",
        subtitle: "Subtitled films that fit the taste you've built.",
        picks: worldPicks,
      });
    }

    const underseenRanked = eligible
      .filter((feature) => isEstablished(feature.film) && feature.film.voteCount < 2_200)
      .map((feature) => {
        const base = this.score(feature, activeProfile);
        return {
          ...base,
          score: 0.5 * base.cosine + 0.24 * base.quality + 0.18 * base.fresh + 0.08 * base.pop,
        };
      })
      .filter((scored) => scored.cosine >= 0.05 && isEstablished(scored.feature.film))
      .sort((a, b) => b.score - a.score);
    const underseenPicks = this.selectRow(underseenRanked, 9, used).map((scored) =>
      this.toPick(scored, true, activeProfile, seedFeatures),
    );
    if (underseenPicks.length >= 2) {
      rows.push({
        key: "underseen",
        title: "Worth seeking out",
        subtitle: "Smaller films that match more than they're watched.",
        picks: underseenPicks,
      });
    }

    return {
      taste: tastePayload(likes, passes),
      hero,
      rows,
      starters: this.starters(new Set([...rated, ...saved, ...used])),
      generatedAt: new Date().toISOString(),
    };
  }

  similar(film: Film, limit = 12): SimilarResponse {
    const target = this.featureFor(film);
    const ranked = this.features
      .filter((feature) => feature.film.id !== film.id)
      .map((feature) => {
        const base = this.score(feature, null);
        const similarity = cosine(feature, target);
        return {
          ...base,
          cosine: similarity,
          score: 0.78 * similarity + 0.12 * base.quality + 0.06 * base.fresh + 0.04 * base.pop,
        };
      })
      .sort((a, b) => b.score - a.score);

    const used = new Set<number>();
    const picked = this.selectRow(ranked, clamp(limit, 2, 24), used);
    const profile: Profile = { vec: new Map(), top: [] };
    return {
      picks: picked.map((scored) =>
        this.toPick(
          scored,
          false,
          profile,
          [target],
          cosine(scored.feature, target),
        ),
      ),
    };
  }

  explain(film: Film, likes: Film[], passes: Film[]): ExplainResponse {
    const target = this.featureFor(film);
    const profile = this.profileFor(likes, passes);
    const scored = this.score(target, profile);
    const seedFeatures = likes.map((like) => this.featureFor(like));
    const seedCosine = Math.max(0, ...seedFeatures.map((seed) => cosine(target, seed)));
    const because = this.becauseFor(target, seedFeatures, false);
    const reasons: string[] = [];
    const seen = new Set<string>();
    const categories = new Set<string>();
    const shared = profile.top
      .filter(({ token }) => target.vec.has(token))
      .sort((a, b) => tokenRank(a.token) - tokenRank(b.token) || b.weight - a.weight);

    for (const { token } of shared) {
      if (categories.has(token[0])) continue;
      const phrase = tokenPhrase(token);
      if (!phrase || seen.has(phrase)) continue;
      categories.add(token[0]);
      seen.add(phrase);
      reasons.push(phrase);
      if (reasons.length >= 3) break;
    }

    if (film.voteAverage >= 7.6 && film.voteCount >= 1_200 && reasons.length < 4) {
      reasons.push("One of the best-reviewed films in the catalogue.");
    }
    if (film.year && film.year >= new Date().getUTCFullYear() - 1 && reasons.length < 4) {
      reasons.push("A new release that lines up with your taste.");
    }

    return {
      match: this.match(scored, true, seedCosine),
      reasons: [...new Set(reasons)].slice(0, 4),
      because,
    };
  }

  taste(likes: Film[], passes: Film[]): TasteProfile {
    return tastePayload(likes, passes);
  }
}
