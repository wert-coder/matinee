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
  // Source material, formats, and franchise mechanics.
  "based on novel or book",
  "based on young adult novel",
  "based on comic",
  "based on comic book",
  "based on video game",
  "based on tv series",
  "based on true story",
  "based on play or musical",
  "based on manga",
  "based on children's book",
  "based on fairy tale",
  "based on short story",
  "based on song, poem or rhyme",
  "based on myths, legends or folklore",
  "sequel",
  "prequel",
  "remake",
  "reboot",
  "live action remake",
  "spin off",
  "aftercreditsstinger",
  "beforecreditsstinger",
  "duringcreditsstinger",
  "movie",
  "film",
  "short film",
  "independent film",
  "3d",
  "imax",
  // Demographic and production labels, not taste.
  "woman director",
  "female director",
  "male director",
  "female protagonist",
  "male protagonist",
  "female lead",
  "male lead",
  "strong female lead",
  "strong female character",
  "asian lead",
  "east asian lead",
  "black lead",
  "black woman",
  "lgbt",
  "lgbtq",
  // Places and nationalities.
  "south korea",
  "north korea",
  "united states of america",
  "usa",
  "england",
  "new york city",
  "new york",
  "london, england",
  "los angeles, california",
  "california",
  "tokyo, japan",
  "paris, france",
  "australia",
  "japan",
  "china",
  "india",
  "france",
  "italy",
  "germany",
  "spain",
  "africa",
  "europe",
  "seoul, south korea",
  "gwangju",
  "han river",
  "massachusetts",
  "new mexico",
  "eastern europe",
  "florida",
  "princeton university",
  "wall street",
  "chinese",
  "japanese",
  "korean",
  "indian",
  "british",
  "american",
  "french",
  "italian",
  "spanish",
  "german",
  "russian",
  "mexican",
  "australian",
  "canadian",
  "irish",
  "scottish",
  "welsh",
  "european",
  "asian",
  // Broad relationship roles.
  "mother",
  "father",
  "husband",
  "wife",
  "son",
  "daughter",
  "brother",
  "sister",
  "parent child relationship",
  "husband wife relationship",
  "mother son relationship",
  "father daughter relationship",
  "mother daughter relationship",
  "father son relationship",
  "uncle niece relationship",
  // Moods and critical abstractions that are too easy to share.
  "disturbed",
  "disturbing",
  "curious",
  "aggressive",
  "vindictive",
  "disgusted",
  "horrified",
  "depressing",
  "amused",
  "playful",
  "lighthearted",
  "joyful",
  "exhilarated",
  "disdainful",
  "introspective",
  "complex",
  "quirky",
  "feel good",
  "intense",
  "exciting",
  "suspenseful",
  "frightening",
  "scary",
  "sad",
  "happy",
  "funny",
  "witty",
  "dark",
  "gritty",
  "violent",
  "brutal",
  "bloody",
  "emotional",
  "touching",
  "heartwarming",
  "thoughtful",
  "melancholy",
  "sadness",
  "loneliness",
  "ambivalent",
  "awestruck",
  "blunt",
  "frantic",
  "hard",
  "grim",
  "tragic",
  "compassionate",
  "adventurer",
  "detached",
  "shocking",
  "biting",
  // Settings that are too generic to carry a recommendation on their own.
  "city",
  "small town",
  "rural area",
  "countryside",
  "high school",
  "college",
  "university",
  "office",
  "work",
  // Broad plot furniture.
  "murder",
  "revenge",
  "survival",
  "alien",
  "monster",
  "detective",
  "police",
  "kidnapping",
  "serial killer",
  "historical event",
]);

/**
 * Keywords broad enough to describe half the catalogue. They can stay in the
 * taste profile, but they never count as recommendation evidence.
 */
const BROAD_KEYWORDS = new Set([
  "social commentary",
  "psychological thriller",
  "character study",
  "dark comedy",
  "satire",
  "parody",
  "superhero",
  "super power",
  "superhero team",
  "villain",
  "hero",
  "politics",
  "political",
  "investigation",
  "murder mystery",
  "mystery",
  "crime",
  "heist",
  "romance",
  "love",
  "friendship",
  "coming of age",
  "family",
  "tragedy",
  "period drama",
  "war",
  "peace",
  "racism",
  "poverty",
  "capitalism",
  "communism",
  "fascism",
  "justice",
  "morality",
  "guilt",
  "redemption",
  "forgiveness",
  "faith",
  "hope",
  "dream",
  "dreams",
  "nightmare",
  "loneliness",
  "grief",
  "loss of loved one",
  "death",
  "dying and death",
]);

/**
 * Plot furniture, settings, professions, and production details. These are
 * useful catalogue tags, but they are too easy to share to prove taste.
 */
const PLOT_KEYWORDS = new Set([
  "autopsy",
  "interrogation",
  "painting",
  "janitor",
  "naval battle",
  "duty",
  "courtroom",
  "trial",
  "prison",
  "escape",
  "chase",
  "high-speed chase",
  "on the run",
  "gunfight",
  "explosion",
  "car crash",
  "hostage",
  "terrorist",
  "assassin",
  "hitman",
  "gangster",
  "mafia",
  "drug dealer",
  "drugs",
  "alcohol",
  "suicide",
  "illness",
  "cancer",
  "hospital",
  "doctor",
  "nurse",
  "teacher",
  "student",
  "school",
  "teenager",
  "teenage girl",
  "teenage boy",
  "pregnancy",
  "birth",
  "baby",
  "child",
  "children",
  "dog",
  "cat",
  "animal",
  "food",
  "cooking",
  "restaurant",
  "hotel",
  "train",
  "ship",
  "airplane",
  "car",
  "motorcycle",
  "robot",
  "android",
  "artificial intelligence (a.i.)",
  "virtual reality",
  "simulation",
  "time travel",
  "alternate universe",
  "parallel universe",
  "multiverse",
  "supernatural",
  "ghost",
  "demon",
  "witch",
  "vampire",
  "zombie",
  "magic",
  "sports",
  "football",
  "basketball",
  "baseball",
  "boxing",
  "racing",
  "music",
  "musician",
  "band",
  "singer",
  "dance",
  "dancing",
  "photography",
  "photographer",
  "writer",
  "author",
  "journalist",
  "reporter",
  "actor",
  "actress",
  "theater",
  "play",
  "book",
  "library",
  "science",
  "scientist",
  "experiment",
  "laboratory",
  "military",
  "soldier",
  "world war ii",
  "vietnam war",
  "iraq war",
  "afghanistan war",
  "president",
  "election",
  "government",
  "cia",
  "fbi",
  "secret service",
  "spy",
  "espionage",
  "conspiracy",
  "cult",
  "religion",
  "church",
  "priest",
  "nun",
  "devil",
  "heaven",
  "hell",
  "angel",
  "god",
  "bible",
  "christmas",
  "halloween",
  "holiday",
  "new year",
  "birthday",
  "wedding",
  "marriage",
  "divorce",
  "family relationships",
  "sibling relationship",
  "dating",
  "sex",
  "bisexuality",
  "homosexuality",
  "transgender",
  "slavery",
  "holocaust",
  "homelessness",
  "memory",
  "memories",
  "identity",
  "self-discovery",
  "midlife crisis",
  "obsession",
  "jealousy",
  "betrayal",
  "trust",
  "lies",
  "deception",
  "secret",
  "secrets",
  "robbery",
  "bank robbery",
  "police officer",
  "cop",
  "prisoner",
  "biography",
  "biographical",
  "true story",
  "documentary",
  "animation",
  "anime",
  "musical",
  "black and white",
  "silent film",
  "short",
  "feature film",
  "cult film",
  "b movie",
  "experimental film",
  "slow burn",
  "twist ending",
  "plot twist",
  "ensemble cast",
  "nonlinear timeline",
  "nonlinear",
  "flashback",
  "voiceover",
  "episodic",
  "road trip",
  "feel-good",
  "slice of life",
  "workplace",
  "family drama",
  "teen drama",
  "crime drama",
  "historical drama",
  "romantic drama",
  "psychological drama",
  "legal",
  "medical",
  "immigrant",
  "heartbreak",
  "time",
  "wartime",
]);

const LANGUAGE_NAMES: Record<string, string> = {
  en: "English",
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

const MAX_KEYWORDS = 32;
const MIN_KEYWORD_WEIGHT = 0.5;
const STRONG_KEYWORD_WEIGHT = 0.6;
const RARE_KEYWORD_WEIGHT = 0.75;
const MIN_EVIDENCE = 0.16;
const MAX_SEEDS = 12;
const MAX_ROWS = 5;

const STAR_WARS_TITLES = new Set([
  "star wars",
  "a new hope",
  "the empire strikes back",
  "return of the jedi",
  "the phantom menace",
  "attack of the clones",
  "revenge of the sith",
  "the force awakens",
  "the last jedi",
  "the rise of skywalker",
  "rogue one",
  "solo",
]);

interface Feature {
  film: Film;
  keywords: { name: string; weight: number }[];
  cast: string[];
  genres: string[];
  language: string;
  year: number | null;
  decade: number | null;
  runtime: number;
  quality: number;
  fresh: number;
  popularity: number;
  confidence: number;
}

interface SeedIndex {
  index: number;
  feature: Feature;
  keywordWeights: Map<string, number>;
  castIndex: Map<string, number>;
  genres: Set<string>;
  language: string;
  decade: number | null;
  runtime: string;
}

interface Evidence {
  director: boolean;
  cast: string[];
  castWeight: number;
  castLead: boolean;
  topCast: number;
  keywords: { name: string; weight: number }[];
  genres: string[];
  language: string | null;
  decade: boolean;
  runtime: boolean;
  strength: number;
  anchored: boolean;
}

interface Scored {
  feature: Feature;
  matches: Evidence[];
  best: Evidence | null;
  bestSeed: SeedIndex | null;
  fit: number;
  penalty: number;
  quality: number;
  fresh: number;
  pop: number;
  avail: number;
  era: number;
  confidence: number;
  score: number;
}

interface DiversityState {
  directors: Map<string, number>;
  actors: Map<string, number>;
  franchises: Map<string, number>;
}

interface Limits {
  directors: number;
  actors: number;
  franchises: number;
  languages: number;
  globalDirectors: number;
  globalActors: number;
  globalFranchises: number;
}

interface Profile {
  directors: Set<string>;
  cast: Map<string, number>;
  keywords: Map<string, number>;
  genres: Map<string, number>;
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

function genreLabel(genre: string): string {
  const lower = genre.toLowerCase();
  return lower === "science fiction" ? "sci-fi" : lower;
}

function sentenceCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function franchiseKey(film: Film): string {
  const lower = film.title.toLowerCase();
  if (lower.includes("star wars")) return "star wars";
  if (STAR_WARS_TITLES.has(lower)) return "star wars";
  if (lower.includes("knives out")) return "knives out";
  if (lower.includes("godzilla")) return "godzilla";
  if (lower.includes("spider-man")) return "spider-man";
  if (lower.startsWith("demon slayer")) return "demon slayer";
  if (lower.startsWith("harry potter")) return "harry potter";
  if (lower.startsWith("fantastic beasts")) return "fantastic beasts";
  if (lower.startsWith("mission: impossible")) return "mission impossible";
  if (lower.startsWith("scream")) return "scream";
  if (lower.startsWith("john wick")) return "john wick";
  if (lower.startsWith("the hunger games")) return "hunger games";
  if (lower.startsWith("planet of the apes")) return "planet of the apes";
  if (lower.startsWith("dawn of the planet")) return "planet of the apes";
  if (lower.startsWith("war for the planet")) return "planet of the apes";
  if (lower.startsWith("rise of the planet")) return "planet of the apes";

  let title = lower.trim().replace(/^the\s+/, "");
  title = title.split(/\s*[:–—]\s*/)[0]?.trim() ?? title;
  title = title.replace(/\s+(part|chapter|episode)\s+.*$/, "").trim();
  title = title.replace(/\s+\d+$/, "").trim();
  return title.length >= 4 ? title : "";
}

function releaseAgeDays(film: Film): number {
  const time = film.releaseDate
    ? Date.parse(`${film.releaseDate}T00:00:00Z`)
    : film.year
      ? Date.UTC(film.year, 6, 1)
      : NaN;
  if (!Number.isFinite(time)) return Infinity;
  return (Date.now() - time) / 86_400_000;
}

function isReleased(film: Film): boolean {
  const days = releaseAgeDays(film);
  return Number.isFinite(days) && days >= 0;
}

function isRecent(film: Film, maxAgeDays: number): boolean {
  const days = releaseAgeDays(film);
  return Number.isFinite(days) && days >= 0 && days <= maxAgeDays;
}

function isCanonAge(film: Film): boolean {
  const year = film.year ?? 0;
  return year >= 1990 && year <= new Date().getUTCFullYear() - 3;
}

function freshnessScore(film: Film): number {
  const days = releaseAgeDays(film);
  if (!Number.isFinite(days)) return 0.2;
  if (days < 0) return 0.7;
  return clamp(1 - days / 3_650, 0.06, 1);
}

function qualityScore(film: Film): number {
  const prior = 6.65;
  const weight = 360;
  const bayes =
    (film.voteCount * film.voteAverage + weight * prior) / (film.voteCount + weight);
  return clamp((bayes - 5.7) / 3.4, 0, 1);
}

function confidenceScore(film: Film): number {
  return clamp(Math.log1p(film.voteCount) / Math.log1p(5_000), 0, 1);
}

function isEstablished(film: Film): boolean {
  if (!isReleased(film)) return false;
  if (film.voteCount >= 500) return true;
  return (film.year ?? 0) >= new Date().getUTCFullYear() - 1 && film.voteCount >= 250;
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

function isNoisyKeyword(keyword: string): boolean {
  if (!keyword || keyword.length > 70) return true;
  if (STOP_KEYWORDS.has(keyword)) return true;
  if (PLOT_KEYWORDS.has(keyword)) return true;
  if (keyword.startsWith("based on ")) return true;
  if (keyword.endsWith("creditsstinger")) return true;
  return false;
}

function isAnchored(evidence: Evidence): boolean {
  if (evidence.director) return true;
  if (evidence.castLead) return true;
  if (evidence.topCast >= 2) return true;

  const strong = evidence.keywords.filter(
    (keyword) => keyword.weight >= STRONG_KEYWORD_WEIGHT,
  ).length;
  const rare = evidence.keywords.some(
    (keyword) => keyword.weight >= RARE_KEYWORD_WEIGHT,
  );
  const hasGenre = evidence.genres.length >= 1;

  if (hasGenre && strong >= 2) return true;
  if (hasGenre && evidence.language && rare) return true;
  return false;
}

export class Recommender {
  private readonly films: Film[];
  private readonly features: Feature[];
  private readonly indexById = new Map<number, number>();
  private readonly keywordDf = new Map<string, number>();
  private readonly maxPopularity: number;
  private readonly external = new Map<number, Feature>();

  constructor(catalogue: Catalogue) {
    this.films = catalogue.films.filter((film) => film && Number.isInteger(film.id));
    this.features = new Array(this.films.length);

    for (let index = 0; index < this.films.length; index += 1) {
      const film = this.films[index];
      this.indexById.set(film.id, index);
      for (const keyword of this.cleanKeywords(film)) {
        this.keywordDf.set(keyword, (this.keywordDf.get(keyword) ?? 0) + 1);
      }
    }

    let popular = 1;
    for (const film of this.films) {
      popular = Math.max(popular, film.popularity);
    }
    this.maxPopularity = popular;

    for (let index = 0; index < this.films.length; index += 1) {
      this.features[index] = this.buildFeature(this.films[index]);
    }
  }

  private cleanKeywords(film: Film): string[] {
    const seen = new Set<string>();
    const keywords: string[] = [];
    for (const raw of film.keywords) {
      const keyword = raw.trim().toLowerCase().replace(/\s+/g, " ");
      if (!keyword || isNoisyKeyword(keyword) || seen.has(keyword)) continue;
      seen.add(keyword);
      keywords.push(keyword);
      if (keywords.length >= MAX_KEYWORDS) break;
    }
    return keywords;
  }

  private keywordSpecificity(keyword: string): number {
    const df = this.keywordDf.get(keyword);
    if (!df) return 0.5;
    const max = Math.log(Math.max(2, this.films.length + 1));
    return clamp(1 - Math.log(df + 1) / max, 0.05, 0.98);
  }

  private buildFeature(film: Film): Feature {
    const keywords = this.cleanKeywords(film)
      .map((name) => ({ name, weight: this.keywordSpecificity(name) }))
      .filter((keyword) => keyword.weight >= MIN_KEYWORD_WEIGHT);

    return {
      film,
      keywords,
      cast: film.cast.map((name) => name.trim()).filter(Boolean).slice(0, 5),
      genres: [...new Set(film.genres.map((genre) => genre.trim()).filter(Boolean))],
      language: film.language || "en",
      year: film.year,
      decade: film.year ? Math.floor(film.year / 10) * 10 : null,
      runtime: film.runtime,
      quality: qualityScore(film),
      fresh: freshnessScore(film),
      popularity: clamp(
        Math.log1p(Math.max(1, film.popularity)) / Math.log1p(this.maxPopularity),
        0,
        1,
      ),
      confidence: confidenceScore(film),
    };
  }

  private featureFor(film: Film): Feature {
    const index = this.indexById.get(film.id);
    if (index !== undefined && this.features[index]) return this.features[index];

    const known = this.external.get(film.id);
    if (known) return known;

    const feature = this.buildFeature(film);
    this.external.set(film.id, feature);
    return feature;
  }

  private seedIndex(feature: Feature, index: number): SeedIndex {
    return {
      index,
      feature,
      keywordWeights: new Map(
        feature.keywords.map((keyword) => [keyword.name, keyword.weight]),
      ),
      castIndex: new Map(feature.cast.map((name, position) => [name, position])),
      genres: new Set(feature.genres),
      language: feature.language,
      decade: feature.decade,
      runtime: runtimeBucket(feature.runtime),
    };
  }

  private matchFor(candidate: Feature, seed: SeedIndex): Evidence {
    const director = Boolean(
      candidate.film.director &&
        candidate.film.director === seed.feature.film.director,
    );

    const castMatches: {
      name: string;
      weight: number;
      lead: boolean;
      top: boolean;
      position: number;
    }[] = [];
    let castWeight = 0;
    let castLead = false;
    let topCast = 0;
    for (let position = 0; position < candidate.cast.length; position += 1) {
      const name = candidate.cast[position];
      const seedPosition = seed.castIndex.get(name);
      if (seedPosition === undefined) continue;

      const lead = seedPosition < 2 && position < 2;
      const top = seedPosition < 3 && position < 3;
      let weight = 0.03;
      if (lead) {
        castWeight += 0.16;
        castLead = true;
        weight = 0.16;
      } else if (seedPosition < 3 || position < 3) {
        castWeight += 0.08;
        weight = 0.08;
      } else {
        castWeight += 0.03;
      }
      if (top) topCast += 1;
      castMatches.push({ name, weight, lead, top, position });
    }
    castWeight = Math.min(0.24, castWeight);

    // Candidate billing order is not evidence strength. Put the people who
    // actually anchor the match first so reasons and signals never credit a
    // supporting cast member for a lead-actor match.
    castMatches.sort(
      (a, b) =>
        Number(b.lead) - Number(a.lead) ||
        Number(b.top) - Number(a.top) ||
        b.weight - a.weight ||
        a.position - b.position,
    );
    const cast = castMatches.map((match) => match.name);

    const keywords: { name: string; weight: number }[] = [];
    for (const keyword of candidate.keywords) {
      if (BROAD_KEYWORDS.has(keyword.name)) continue;
      const weight = seed.keywordWeights.get(keyword.name);
      if (weight !== undefined) keywords.push({ name: keyword.name, weight });
    }
    keywords.sort((a, b) => b.weight - a.weight);

    const genres = candidate.genres.filter((genre) => seed.genres.has(genre));
    const language =
      !isEnglish(candidate.language) && candidate.language === seed.language
        ? candidate.language
        : null;
    const decade = Boolean(
      candidate.decade !== null && candidate.decade === seed.decade,
    );
    const runtime = Boolean(
      runtimeBucket(candidate.runtime) &&
        runtimeBucket(candidate.runtime) === seed.runtime,
    );

    let strength = 0;
    if (director) strength += 0.55;
    strength += castWeight;

    let keywordWeight = 0;
    for (const keyword of keywords.slice(0, 3)) {
      keywordWeight += 0.22 * keyword.weight ** 1.5;
    }
    strength += Math.min(0.32, keywordWeight);
    strength += Math.min(0.06, genres.length * 0.02);
    if (language) strength += 0.04;
    if (decade) strength += 0.015;
    if (runtime) strength += 0.008;
    strength = clamp(strength, 0, 0.95);

    const evidence: Evidence = {
      director,
      cast,
      castWeight,
      castLead,
      topCast,
      keywords,
      genres,
      language,
      decade,
      runtime,
      strength,
      anchored: false,
    };
    evidence.anchored = isAnchored(evidence);
    return evidence;
  }

  private specificityScore(feature: Feature): number {
    const weights = feature.keywords
      .map((keyword) => keyword.weight)
      .sort((a, b) => b - a)
      .slice(0, 4);
    return weights.length
      ? weights.reduce((total, weight) => total + weight, 0) / weights.length
      : 0;
  }

  private recencyScore(feature: Feature): number {
    return feature.year ? clamp((feature.year - 1985) / 40, 0, 1) : 0.5;
  }

  private selectSeeds(likes: Film[]): Feature[] {
    const unique: Feature[] = [];
    const seen = new Set<number>();
    for (const film of likes) {
      if (seen.has(film.id)) continue;
      seen.add(film.id);
      unique.push(this.featureFor(film));
    }
    if (unique.length <= MAX_SEEDS) return unique;

    const candidates = unique.map((feature) => ({
      feature,
      value:
        0.4 * feature.quality +
        0.25 * this.specificityScore(feature) +
        0.2 * this.recencyScore(feature) +
        0.15 * feature.confidence,
    }));

    const picked: Feature[] = [];
    while (picked.length < MAX_SEEDS) {
      let best: { feature: Feature; value: number } | null = null;
      let bestValue = -Infinity;

      for (const candidate of candidates) {
        if (picked.includes(candidate.feature)) continue;
        let similarity = 0;
        for (const chosen of picked) {
          similarity = Math.max(
            similarity,
            this.matchFor(candidate.feature, this.seedIndex(chosen, 0)).strength,
          );
        }
        const value = candidate.value - 0.6 * similarity;
        if (value > bestValue) {
          bestValue = value;
          best = candidate;
        }
      }

      if (!best) break;
      picked.push(best.feature);
    }

    return picked;
  }

  private orderSeeds(seeds: SeedIndex[]): SeedIndex[] {
    if (seeds.length <= 2) return seeds;

    const candidates = seeds
      .map((seed) => {
        let similarity = 0;
        for (const other of seeds) {
          if (other === seed) continue;
          similarity += this.matchFor(seed.feature, other).strength;
        }
        const centrality = similarity / Math.max(1, seeds.length - 1);
        return {
          seed,
          value:
            0.45 * centrality +
            0.2 * seed.feature.quality +
            0.2 * this.specificityScore(seed.feature) +
            0.15 * this.recencyScore(seed.feature),
        };
      })
      .sort((a, b) => b.value - a.value);

    const picked: SeedIndex[] = [];
    while (picked.length < Math.min(4, candidates.length)) {
      let best: { seed: SeedIndex; value: number } | null = null;
      let bestValue = -Infinity;

      for (const candidate of candidates) {
        if (picked.includes(candidate.seed)) continue;
        let similarity = 0;
        for (const chosen of picked) {
          similarity = Math.max(
            similarity,
            this.matchFor(candidate.seed.feature, chosen).strength,
          );
        }
        const value = candidate.value - 0.6 * similarity;
        if (value > bestValue) {
          bestValue = value;
          best = candidate;
        }
      }

      if (!best) break;
      picked.push(best.seed);
    }

    return picked;
  }

  private buildProfile(features: Feature[]): Profile {
    const profile: Profile = {
      directors: new Set(),
      cast: new Map(),
      keywords: new Map(),
      genres: new Map(),
    };

    for (const feature of features) {
      if (feature.film.director) profile.directors.add(feature.film.director);

      feature.cast.slice(0, 3).forEach((name, position) => {
        const weight = position === 0 ? 1 : position === 1 ? 0.7 : 0.5;
        profile.cast.set(name, Math.max(profile.cast.get(name) ?? 0, weight));
      });

      for (const keyword of feature.keywords) {
        profile.keywords.set(
          keyword.name,
          Math.max(profile.keywords.get(keyword.name) ?? 0, keyword.weight),
        );
      }

      for (const genre of feature.genres) {
        profile.genres.set(genre, (profile.genres.get(genre) ?? 0) + 1);
      }
    }

    return profile;
  }

  private aversion(
    feature: Feature,
    passSeeds: SeedIndex[],
    passProfile: Profile,
    likeProfile: Profile,
  ): number {
    let penalty = 0;

    const director = feature.film.director;
    if (
      director &&
      passProfile.directors.has(director) &&
      !likeProfile.directors.has(director)
    ) {
      penalty += 0.4;
    }

    const lead = feature.cast[0];
    if (lead && passProfile.cast.has(lead) && !likeProfile.cast.has(lead)) {
      penalty += 0.25;
    }

    for (const [name, weight] of passProfile.cast) {
      if (
        weight >= 0.7 &&
        feature.cast.slice(0, 3).includes(name) &&
        !likeProfile.cast.has(name)
      ) {
        penalty += 0.1;
        break;
      }
    }

    let keywordPenalty = 0;
    for (const keyword of feature.keywords) {
      if (keyword.weight < STRONG_KEYWORD_WEIGHT) continue;
      if (
        !passProfile.keywords.has(keyword.name) ||
        likeProfile.keywords.has(keyword.name)
      ) {
        continue;
      }
      keywordPenalty += 0.1;
    }
    penalty += Math.min(0.2, keywordPenalty);

    if (feature.genres.length) {
      const passOnlyGenres = feature.genres.filter(
        (genre) => passProfile.genres.has(genre) && !likeProfile.genres.has(genre),
      );
      if (passOnlyGenres.length === feature.genres.length) penalty += 0.08;
    }

    let filmPenalty = 0;
    for (const seed of passSeeds) {
      const evidence = this.matchFor(feature, seed);
      if (evidence.anchored) {
        filmPenalty = Math.max(filmPenalty, evidence.strength);
      }
    }
    penalty = Math.max(penalty, filmPenalty * 0.55);

    return clamp(penalty, 0, 0.6);
  }

  private availabilityScore(film: Film, region: string): number {
    if (!region) return 0.5;
    const entry = film.watch?.[region];
    if (!entry) return 0.15;
    if (entry.f?.length) return 1;
    if (entry.r?.length || entry.b?.length) return 0.62;
    return 0.25;
  }

  private eraFit(feature: Feature, seeds: SeedIndex[]): number {
    if (!feature.year || !seeds.length) return 0.5;
    let best = 0;
    for (const seed of seeds) {
      if (!seed.feature.year) continue;
      best = Math.max(
        best,
        1 - Math.min(1, Math.abs(feature.year - seed.feature.year) / 45),
      );
    }
    return best;
  }

  private evaluate(
    feature: Feature,
    seeds: SeedIndex[],
    passSeeds: SeedIndex[],
    passProfile: Profile,
    likeProfile: Profile,
    region: string,
  ): Scored {
    const quality = feature.quality;
    const fresh = feature.fresh;
    const pop = feature.popularity;
    const avail = this.availabilityScore(feature.film, region);
    const era = this.eraFit(feature, seeds);
    const confidence = feature.confidence;

    const matches = seeds.map((seed) => this.matchFor(feature, seed));
    const ranked = matches
      .map((evidence, index) => ({ evidence, seed: seeds[index] }))
      .filter(
        (entry) =>
          entry.evidence.anchored && entry.evidence.strength >= MIN_EVIDENCE,
      )
      .sort((a, b) => b.evidence.strength - a.evidence.strength);

    if (!ranked.length) {
      return {
        feature,
        matches,
        best: null,
        bestSeed: null,
        fit: 0,
        penalty: 0,
        quality,
        fresh,
        pop,
        avail,
        era,
        confidence,
        score: -1,
      };
    }

    const best = ranked[0].evidence;
    const bestSeed = ranked[0].seed;

    let affinity = best.strength;
    if (ranked[1]) affinity += ranked[1].evidence.strength * 0.3;
    if (ranked[2]) affinity += ranked[2].evidence.strength * 0.12;
    affinity = clamp(affinity, 0, 0.95);

    const penalty = this.aversion(feature, passSeeds, passProfile, likeProfile);
    const fit = clamp(affinity - penalty, 0, 0.95);

    const score =
      0.7 * fit +
      0.11 * quality +
      0.05 * fresh +
      0.03 * pop +
      0.07 * avail +
      0.02 * confidence +
      0.02 * era;

    return {
      feature,
      matches,
      best,
      bestSeed,
      fit,
      penalty,
      quality,
      fresh,
      pop,
      avail,
      era,
      confidence,
      score,
    };
  }

  private matchPercentage(fit: number): number {
    if (fit <= 0) return 0;
    const normalized = clamp((fit - 0.12) / 0.72, 0, 1);
    return Math.round(50 + 46 * normalized ** 0.85);
  }

  private reasonFor(seed: Feature, evidence: Evidence): string {
    const title = seed.film.title;
    const keywords = evidence.keywords.slice(0, 2);

    if (evidence.director && seed.film.director) {
      return `Another ${seed.film.director} film, after ${title}.`;
    }

    if (evidence.castLead && evidence.cast.length) {
      const actor = evidence.cast[0];
      if (keywords.length >= 2) {
        return `${actor} again, with the same ${keywords[0].name} and ${keywords[1].name} streak as ${title}.`;
      }
      if (keywords.length === 1) {
        return `${actor} again, in the same ${keywords[0].name} lane as ${title}.`;
      }
      return `${actor} again, after ${title}.`;
    }

    if (evidence.topCast >= 2) {
      const names = evidence.cast.slice(0, 2).join(" and ");
      if (keywords.length) {
        return `${names} again, in the same ${keywords[0].name} lane as ${title}.`;
      }
      return `${names} again, after ${title}.`;
    }

    if (keywords.length >= 2) {
      return `${sentenceCase(keywords[0].name)} and ${keywords[1].name}, like ${title}.`;
    }

    if (keywords.length === 1 && evidence.language) {
      const genre = evidence.genres[0];
      return genre
        ? `Another ${languageName(evidence.language)} ${genreLabel(genre)} with ${title}'s ${keywords[0].name} thread.`
        : `Another ${languageName(evidence.language)} film with ${title}'s ${keywords[0].name} thread.`;
    }

    if (evidence.language) {
      return `Another ${languageName(evidence.language)} film in ${title}'s lane.`;
    }

    return `A close neighbour to ${title}.`;
  }

  private signalsFor(seed: Feature | null, evidence: Evidence | null): string[] {
    if (!seed || !evidence) return [];

    const labels: string[] = [];
    if (evidence.director && seed.film.director) labels.push(seed.film.director);
    if (evidence.cast.length) labels.push(evidence.cast[0]);
    for (const keyword of evidence.keywords.slice(0, 2)) {
      if (keyword.weight >= STRONG_KEYWORD_WEIGHT) labels.push(keyword.name);
    }
    if (!labels.length && evidence.language) {
      labels.push(languageName(evidence.language));
    }
    return [...new Set(labels)].slice(0, 3);
  }

  private toPick(
    scored: Scored,
    seed: Feature | null,
    evidence: Evidence | null,
    fit: number,
  ): Pick {
    const because: Because | null =
      seed && evidence
        ? {
            id: seed.film.id,
            title: seed.film.title,
            reason: this.reasonFor(seed, evidence),
          }
        : null;

    return {
      id: scored.feature.film.id,
      score: round(scored.score, 4),
      match: this.matchPercentage(fit),
      because,
      signals: this.signalsFor(seed, evidence),
    };
  }

  private editorialPick(scored: Scored): Pick {
    return {
      id: scored.feature.film.id,
      score: round(scored.score, 4),
      match: 0,
      because: null,
      signals: [],
    };
  }

  private createState(): DiversityState {
    return {
      directors: new Map(),
      actors: new Map(),
      franchises: new Map(),
    };
  }

  private noteFilm(film: Film, state: DiversityState): void {
    if (film.director) {
      state.directors.set(film.director, (state.directors.get(film.director) ?? 0) + 1);
    }
    if (film.cast[0]) {
      state.actors.set(film.cast[0], (state.actors.get(film.cast[0]) ?? 0) + 1);
    }
    const franchise = franchiseKey(film);
    if (franchise) {
      state.franchises.set(franchise, (state.franchises.get(franchise) ?? 0) + 1);
    }
  }

  private limits(overrides: Partial<Limits> = {}): Limits {
    return {
      directors: 1,
      actors: 1,
      franchises: 1,
      languages: 4,
      globalDirectors: 2,
      globalActors: 2,
      globalFranchises: 1,
      ...overrides,
    };
  }

  private select(
    pool: Scored[],
    count: number,
    used: Set<number>,
    state: DiversityState,
    limits: Limits,
  ): Scored[] {
    const picked: Scored[] = [];
    const localDirectors = new Map<string, number>();
    const localActors = new Map<string, number>();
    const localFranchises = new Map<string, number>();
    const localLanguages = new Map<string, number>();
    const sorted = [...pool].sort((a, b) => b.score - a.score);

    const take = (relaxed: boolean): void => {
      for (const scored of sorted) {
        if (picked.length >= count) return;
        const film = scored.feature.film;
        if (used.has(film.id)) continue;

        if (film.director) {
          const globalLimit = limits.globalDirectors;
          if ((state.directors.get(film.director) ?? 0) >= globalLimit) continue;
          const rowLimit = limits.directors;
          if ((localDirectors.get(film.director) ?? 0) >= rowLimit) continue;
        }

        if (film.cast[0]) {
          const globalLimit = limits.globalActors;
          if ((state.actors.get(film.cast[0]) ?? 0) >= globalLimit) continue;
          const rowLimit = limits.actors;
          if ((localActors.get(film.cast[0]) ?? 0) >= rowLimit) continue;
        }

        const franchise = franchiseKey(film);
        if (franchise) {
          const globalLimit = limits.globalFranchises;
          if ((state.franchises.get(franchise) ?? 0) >= globalLimit) continue;
          const rowLimit = limits.franchises;
          if ((localFranchises.get(franchise) ?? 0) >= rowLimit) continue;
        }

        const languageLimit = limits.languages + (relaxed ? 2 : 0);
        if ((localLanguages.get(film.language) ?? 0) >= languageLimit) continue;

        picked.push(scored);
        used.add(film.id);
        if (film.director) {
          localDirectors.set(
            film.director,
            (localDirectors.get(film.director) ?? 0) + 1,
          );
        }
        if (film.cast[0]) {
          localActors.set(film.cast[0], (localActors.get(film.cast[0]) ?? 0) + 1);
        }
        if (franchise) {
          localFranchises.set(
            franchise,
            (localFranchises.get(franchise) ?? 0) + 1,
          );
        }
        localLanguages.set(film.language, (localLanguages.get(film.language) ?? 0) + 1);
        this.noteFilm(film, state);
      }
    };

    take(false);
    if (picked.length < count) take(true);
    return picked;
  }

  private editorialScored(feature: Feature, score: number, region: string): Scored {
    return {
      feature,
      matches: [],
      best: null,
      bestSeed: null,
      fit: 0,
      penalty: 0,
      quality: feature.quality,
      fresh: feature.fresh,
      pop: feature.popularity,
      avail: this.availabilityScore(feature.film, region),
      era: 0.5,
      confidence: feature.confidence,
      score,
    };
  }

  private starters(
    exclude: Set<number>,
    passSeeds: SeedIndex[],
    passProfile: Profile,
    region: string,
  ): number[] {
    const emptyProfile = this.buildProfile([]);
    const candidates = this.features
      .filter((feature) => !exclude.has(feature.film.id))
      .filter(
        (feature) =>
          isReleased(feature.film) &&
          feature.film.posterPath &&
          (feature.film.year ?? 0) >= 1990 &&
          feature.film.voteCount >= 1_200 &&
          feature.quality >= 0.38,
      )
      .map((feature) => {
        const aversion = this.aversion(
          feature,
          passSeeds,
          passProfile,
          emptyProfile,
        );
        return {
          feature,
          score:
            0.38 * feature.quality +
            0.28 * feature.popularity +
            0.14 * feature.confidence +
            0.08 * feature.fresh +
            0.12 * this.availabilityScore(feature.film, region) -
            0.3 * aversion,
        };
      })
      .sort((a, b) => b.score - a.score);

    const picked: number[] = [];
    const genreCount = new Map<string, number>();
    const decadeCount = new Map<number, number>();
    const directors = new Set<string>();
    const franchises = new Set<string>();
    let english = 0;

    const take = (relaxed: boolean): void => {
      for (const { feature } of candidates) {
        if (picked.length >= 16) return;
        if (picked.includes(feature.film.id)) continue;

        const genre = feature.genres[0] ?? "";
        const decade = feature.decade ?? 0;

        if (!relaxed) {
          if (feature.film.director && directors.has(feature.film.director)) continue;
          const franchise = franchiseKey(feature.film);
          if (franchise && franchises.has(franchise)) continue;
          if (genre && (genreCount.get(genre) ?? 0) >= 2) continue;
          if (decade && (decadeCount.get(decade) ?? 0) >= 4) continue;
          if (isEnglish(feature.language) && english >= 12) continue;
        }

        picked.push(feature.film.id);
        if (feature.film.director) directors.add(feature.film.director);
        const franchise = franchiseKey(feature.film);
        if (franchise) franchises.add(franchise);
        if (genre) genreCount.set(genre, (genreCount.get(genre) ?? 0) + 1);
        if (decade) decadeCount.set(decade, (decadeCount.get(decade) ?? 0) + 1);
        if (isEnglish(feature.language)) english += 1;
      }
    };

    take(false);
    if (picked.length < 12) take(true);
    return picked;
  }

  private tastePayload(likes: Film[], passes: Film[]): TasteProfile {
    return {
      count: likes.length + passes.length,
      loves: likes.length,
      passes: passes.length,
      genres: countSignals(likes, (film) => film.genres).slice(0, 8),
      keywords: countSignals(likes, (film) =>
        this.featureFor(film).keywords.map((keyword) => keyword.name),
      ).slice(0, 12),
      directors: countSignals(likes, (film) =>
        film.director ? [film.director] : [],
      ).slice(0, 8),
      decades: countSignals(likes, (film) =>
        film.year ? [String(Math.floor(film.year / 10) * 10)] : [],
      ).slice(0, 6),
      updatedAt: new Date().toISOString(),
    };
  }

  private guestResponse(
    base: Feature[],
    passes: Film[],
    passSeeds: SeedIndex[],
    passProfile: Profile,
    region: string,
    exclude: Set<number>,
  ): RecommendationResponse {
    const emptyProfile = this.buildProfile([]);
    const state = this.createState();
    const used = new Set<number>();
    const rows: RecommendationRow[] = [];

    const push = (
      key: string,
      title: string,
      subtitle: string,
      picks: Scored[],
    ): void => {
      if (picks.length < 2) return;
      rows.push({
        key,
        title,
        subtitle,
        picks: picks.map((scored) => this.editorialPick(scored)),
      });
    };

    const popular = base
      .filter((feature) => isEstablished(feature.film) && feature.quality >= 0.35)
      .map((feature) => {
        const aversion = this.aversion(
          feature,
          passSeeds,
          passProfile,
          emptyProfile,
        );
        return this.editorialScored(
          feature,
          0.42 * feature.quality +
            0.3 * feature.popularity +
            0.18 * feature.fresh +
            0.1 * this.availabilityScore(feature.film, region) -
            0.3 * aversion,
          region,
        );
      });
    push(
      "popular",
      "Popular right now",
      "The films people are actually watching this week.",
      this.select(
        popular,
        8,
        used,
        state,
        this.limits({ globalDirectors: 1, globalActors: 1 }),
      ),
    );

    const fresh = base
      .filter(
        (feature) =>
          isEstablished(feature.film) &&
          isRecent(feature.film, 550) &&
          feature.quality >= 0.38,
      )
      .map((feature) => {
        const aversion = this.aversion(
          feature,
          passSeeds,
          passProfile,
          emptyProfile,
        );
        return this.editorialScored(
          feature,
          0.5 * feature.quality +
            0.32 * feature.fresh +
            0.18 * feature.popularity -
            0.3 * aversion,
          region,
        );
      });
    push(
      "new",
      "New and worth your night",
      "Fresh releases with the strongest reviews.",
      this.select(
        fresh,
        8,
        used,
        state,
        this.limits({ globalDirectors: 1, globalActors: 1 }),
      ),
    );

    const canon = base
      .filter(
        (feature) =>
          isCanonAge(feature.film) &&
          feature.film.voteCount >= 3_000 &&
          feature.quality >= 0.52,
      )
      .map((feature) => {
        const aversion = this.aversion(
          feature,
          passSeeds,
          passProfile,
          emptyProfile,
        );
        return this.editorialScored(
          feature,
          0.86 * feature.quality +
            0.06 * feature.fresh +
            0.05 * feature.popularity +
            0.03 * this.availabilityScore(feature.film, region) -
            0.3 * aversion,
          region,
        );
      });
    push(
      "acclaimed",
      "The modern canon",
      "Recent classics that have already earned their reputation.",
      this.select(
        canon,
        8,
        used,
        state,
        this.limits({ globalDirectors: 1, globalActors: 1 }),
      ),
    );

    const world = base
      .filter(
        (feature) =>
          !isEnglish(feature.language) &&
          feature.quality >= 0.42 &&
          feature.film.voteCount >= 1_000,
      )
      .map((feature) => {
        const aversion = this.aversion(
          feature,
          passSeeds,
          passProfile,
          emptyProfile,
        );
        return this.editorialScored(
          feature,
          0.6 * feature.quality +
            0.15 * feature.fresh +
            0.15 * feature.popularity +
            0.1 * this.availabilityScore(feature.film, region) -
            0.3 * aversion,
          region,
        );
      });
    push(
      "world",
      "Beyond English",
      "Subtitled films that don't need a passport.",
      this.select(
        world,
        8,
        used,
        state,
        this.limits({ languages: 3, globalDirectors: 1, globalActors: 1 }),
      ),
    );

    if (rows.length < 3) {
      const different = base
        .filter(
          (feature) =>
            isCanonAge(feature.film) &&
            feature.quality >= 0.5 &&
            feature.film.voteCount >= 2_000,
        )
        .map((feature) => {
          const aversion = this.aversion(
            feature,
            passSeeds,
            passProfile,
            emptyProfile,
          );
          return this.editorialScored(
            feature,
            0.7 * feature.quality +
              0.15 * feature.fresh +
              0.15 * feature.popularity -
              0.3 * aversion,
            region,
          );
        });
      push(
        "wide",
        "A different lane",
        "Highly rated films outside the usual lanes.",
        this.select(
          different,
          8,
          used,
          state,
          this.limits({ globalDirectors: 1, globalActors: 1 }),
        ),
      );
    }

    return {
      taste: this.tastePayload([], passes),
      hero: null,
      rows: rows.slice(0, MAX_ROWS),
      starters: this.starters(
        new Set([...exclude, ...used]),
        passSeeds,
        passProfile,
        region,
      ),
      generatedAt: new Date().toISOString(),
    };
  }

  private editorialFallback(
    base: Feature[],
    used: Set<number>,
    state: DiversityState,
    likeProfile: Profile,
    passSeeds: SeedIndex[],
    passProfile: Profile,
    region: string,
    maxRows: number,
  ): RecommendationRow[] {
    if (maxRows <= 0) return [];
    const rows: RecommendationRow[] = [];

    const canon = base
      .filter(
        (feature) =>
          !used.has(feature.film.id) &&
          isCanonAge(feature.film) &&
          feature.film.voteCount >= 3_000 &&
          feature.quality >= 0.55,
      )
      .map((feature) => {
        const aversion = this.aversion(
          feature,
          passSeeds,
          passProfile,
          likeProfile,
        );
        return this.editorialScored(
          feature,
          0.86 * feature.quality +
            0.06 * feature.fresh +
            0.05 * feature.popularity +
            0.03 * this.availabilityScore(feature.film, region) -
            0.3 * aversion,
          region,
        );
      });
    const canonPicks = this.select(
      canon,
      8,
      used,
      state,
      this.limits({ globalDirectors: 1, globalActors: 1 }),
    );
    if (canonPicks.length >= 2) {
      rows.push({
        key: "acclaimed",
        title: "The modern canon",
        subtitle: "Widely loved films, not tuned to your ratings.",
        picks: canonPicks.map((scored) => this.editorialPick(scored)),
      });
    }
    if (rows.length >= maxRows) return rows;

    const topGenres = new Set(
      [...likeProfile.genres.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([genre]) => genre),
    );

    const buildDifferent = (outsideTaste: boolean): Scored[] =>
      base
        .filter(
          (feature) =>
            !used.has(feature.film.id) &&
            isCanonAge(feature.film) &&
            feature.quality >= 0.5 &&
            feature.film.voteCount >= 2_000 &&
            (!outsideTaste ||
              !feature.genres.some((genre) => topGenres.has(genre))),
        )
        .map((feature) => {
          const aversion = this.aversion(
            feature,
            passSeeds,
            passProfile,
            likeProfile,
          );
          return this.editorialScored(
            feature,
            0.7 * feature.quality +
              0.15 * feature.fresh +
              0.15 * feature.popularity -
              0.3 * aversion,
            region,
          );
        });

    let different = buildDifferent(true);
    if (different.length < 2) different = buildDifferent(false);
    const differentPicks = this.select(
      different,
      8,
      used,
      state,
      this.limits({ globalDirectors: 1, globalActors: 1 }),
    );
    if (differentPicks.length >= 2) {
      rows.push({
        key: "wide",
        title: "A different lane",
        subtitle: "Highly rated films outside your usual signals.",
        picks: differentPicks.map((scored) => this.editorialPick(scored)),
      });
    }

    return rows.slice(0, maxRows);
  }

  private personalResponse(
    base: Feature[],
    likes: Film[],
    passes: Film[],
    seeds: SeedIndex[],
    passSeeds: SeedIndex[],
    passProfile: Profile,
    likeProfile: Profile,
    region: string,
    exclude: Set<number>,
  ): RecommendationResponse {
    const taste = this.tastePayload(likes, passes);
    const ordered = base
      .map((feature) =>
        this.evaluate(
          feature,
          seeds,
          passSeeds,
          passProfile,
          likeProfile,
          region,
        ),
      )
      .filter((scored) => scored.best !== null && scored.fit > 0)
      .sort((a, b) => b.score - a.score);

    if (!ordered.length) {
      const fallback = this.guestResponse(
        base,
        passes,
        passSeeds,
        passProfile,
        region,
        exclude,
      );
      return {
        taste,
        hero: null,
        rows: fallback.rows.slice(0, 2),
        starters: fallback.starters,
        generatedAt: new Date().toISOString(),
      };
    }

    const state = this.createState();
    const used = new Set<number>();
    const rows: RecommendationRow[] = [];

    const seedFranchises = new Set(
      seeds
        .map((seed) => franchiseKey(seed.feature.film))
        .filter((key): key is string => Boolean(key)),
    );
    const heroEligible = (scored: Scored): boolean =>
      isEstablished(scored.feature.film) &&
      scored.quality >= 0.45 &&
      scored.fit >= 0.3;
    const heroScored =
      ordered.find(
        (scored) =>
          heroEligible(scored) &&
          !seedFranchises.has(franchiseKey(scored.feature.film)),
      ) ??
      ordered.find(heroEligible) ??
      null;
    const hero = heroScored
      ? this.toPick(
          heroScored,
          heroScored.bestSeed?.feature ?? null,
          heroScored.best,
          heroScored.fit,
        )
      : null;
    if (heroScored) {
      used.add(heroScored.feature.film.id);
      this.noteFilm(heroScored.feature.film, state);
    }

    const seedRow = (seed: SeedIndex): RecommendationRow | null => {
      const pool = ordered
        .filter((scored) => {
          const evidence = scored.matches[seed.index];
          if (!evidence || !evidence.anchored || evidence.strength < 0.2) {
            return false;
          }

          const film = scored.feature.film;
          if (isEstablished(film)) {
            return scored.quality >= 0.28;
          }

          // A cult title can still earn a seed row with rare, repeated evidence
          // and a solid audience score. This is not a general low-quality pass.
          return (
            film.voteCount >= 150 &&
            film.voteAverage >= 7.2 &&
            scored.quality >= 0.35 &&
            evidence.strength >= 0.3 &&
            evidence.keywords.length >= 2
          );
        })
        .map((scored) => {
          const evidence = scored.matches[seed.index]!;
          return {
            ...scored,
            score:
              0.68 * evidence.strength +
              0.12 * scored.quality +
              0.06 * scored.fresh +
              0.04 * scored.pop +
              0.06 * scored.avail +
              0.02 * scored.confidence +
              0.02 * scored.era,
          };
        });

      const picked = this.select(
        pool,
        6,
        used,
        state,
        this.limits({
          directors: 2,
          actors: 2,
          globalDirectors: seeds.length === 1 ? 3 : 2,
          globalActors: 2,
        }),
      );
      if (picked.length < 2) return null;
      if (seeds.length > 2 && picked.length < 3) return null;

      if (picked.length === 2) {
        const kinds = picked.map((scored) => {
          const evidence = scored.matches[seed.index]!;
          return {
            people:
              evidence.director ||
              evidence.castLead ||
              evidence.topCast >= 2,
            theme: evidence.keywords.length >= 2,
          };
        });
        const mixed =
          kinds.some((kind) => kind.people) && kinds.some((kind) => kind.theme);
        if (!mixed) return null;
      }

      return {
        key: `because-${seed.feature.film.id}`,
        title: `More like ${seed.feature.film.title}`,
        subtitle: "The nearest neighbours to a film you loved.",
        picks: picked.map((scored) => {
          const evidence = scored.matches[seed.index] ?? null;
          return this.toPick(
            scored,
            seed.feature,
            evidence,
            evidence?.strength ?? 0,
          );
        }),
      };
    };

    const newRow = (): RecommendationRow | null => {
      const pool = ordered
        .filter(
          (scored) =>
            scored.fit >= 0.16 &&
            scored.quality >= 0.28 &&
            isEstablished(scored.feature.film) &&
            releaseAgeDays(scored.feature.film) <= 730,
        )
        .map((scored) => ({
          ...scored,
          score:
            0.64 * scored.fit +
            0.12 * scored.quality +
            0.14 * scored.fresh +
            0.05 * scored.avail +
            0.03 * scored.pop +
            0.02 * scored.confidence,
        }));

      const picked = this.select(
        pool,
        5,
        used,
        state,
        this.limits({ directors: 1, globalDirectors: 2 }),
      );
      if (picked.length < 3) return null;

      return {
        key: "new",
        title: "New in your lane",
        subtitle: "Recent releases that share your signals.",
        picks: picked.map((scored) =>
          this.toPick(
            scored,
            scored.bestSeed?.feature ?? null,
            scored.best,
            scored.fit,
          ),
        ),
      };
    };

    const worldRow = (): RecommendationRow | null => {
      const pool = ordered
        .filter(
          (scored) =>
            !isEnglish(scored.feature.language) &&
            scored.fit >= 0.16 &&
            scored.quality >= 0.28 &&
            isEstablished(scored.feature.film),
        )
        .map((scored) => ({
          ...scored,
          score:
            0.64 * scored.fit +
            0.14 * scored.quality +
            0.06 * scored.fresh +
            0.1 * scored.avail +
            0.04 * scored.pop +
            0.02 * scored.confidence,
        }));

      const picked = this.select(
        pool,
        5,
        used,
        state,
        this.limits({ languages: 3, directors: 1, globalDirectors: 2 }),
      );
      if (picked.length < 3) return null;

      return {
        key: "world",
        title: "Beyond English",
        subtitle: "Subtitled films in the same territory.",
        picks: picked.map((scored) =>
          this.toPick(
            scored,
            scored.bestSeed?.feature ?? null,
            scored.best,
            scored.fit,
          ),
        ),
      };
    };

    const underseenRow = (): RecommendationRow | null => {
      const pool = ordered
        .filter(
          (scored) =>
            scored.fit >= 0.16 &&
            scored.quality >= 0.4 &&
            scored.feature.film.voteCount >= 250 &&
            scored.feature.film.voteCount <= 4_000 &&
            isReleased(scored.feature.film),
        )
        .map((scored) => ({
          ...scored,
          score:
            0.6 * scored.fit +
            0.2 * scored.quality +
            0.08 * scored.avail +
            0.06 * scored.fresh +
            0.04 * scored.confidence +
            0.02 * scored.pop,
        }));

      const picked = this.select(
        pool,
        4,
        used,
        state,
        this.limits({ directors: 1, globalDirectors: 2 }),
      );
      if (picked.length < 3) return null;

      return {
        key: "underseen",
        title: "Worth seeking out",
        subtitle: "Smaller films that match more than they're watched.",
        picks: picked.map((scored) =>
          this.toPick(
            scored,
            scored.bestSeed?.feature ?? null,
            scored.best,
            scored.fit,
          ),
        ),
      };
    };

    const seedOrder = this.orderSeeds(seeds);
    let tonightRow: RecommendationRow | null = null;

    if (seeds.length >= 3) {
      const pool = ordered
        .filter(
          (scored) =>
            scored.fit >= 0.24 &&
            scored.quality >= 0.36 &&
            isEstablished(scored.feature.film),
        )
        .map((scored) => ({
          ...scored,
          score:
            0.66 * scored.fit +
            0.12 * scored.quality +
            0.06 * scored.fresh +
            0.04 * scored.pop +
            0.07 * scored.avail +
            0.03 * scored.confidence +
            0.02 * scored.era,
        }));

      const picked = this.select(
        pool,
        7,
        used,
        state,
        this.limits({ directors: 1, globalDirectors: 2 }),
      );
      if (picked.length >= 3) {
        tonightRow = {
          key: "for-you",
          title: "Tonight, in your lane",
          subtitle: "The strongest evidence across the films you love.",
          picks: picked.map((scored) =>
            this.toPick(
              scored,
              scored.bestSeed?.feature ?? null,
              scored.best,
              scored.fit,
            ),
          ),
        };
      }
    }

    const seedRows: RecommendationRow[] = [];

    for (const seed of seedOrder) {
      if (seedRows.length >= 2) break;
      const row = seedRow(seed);
      if (row) seedRows.push(row);
    }

    const recentRow = newRow();

    if (tonightRow) rows.push(tonightRow);
    for (const row of seedRows) {
      if (rows.length >= MAX_ROWS) break;
      rows.push(row);
    }
    if (recentRow && rows.length < MAX_ROWS) rows.push(recentRow);

    if (rows.length < MAX_ROWS) {
      const row = worldRow();
      if (row) rows.push(row);
    }

    if (rows.length < MAX_ROWS) {
      const row = underseenRow();
      if (row) rows.push(row);
    }

    if (!rows.length) {
      const fallback = this.guestResponse(
        base.filter((feature) => !used.has(feature.film.id)),
        passes,
        passSeeds,
        passProfile,
        region,
        exclude,
      );
      return {
        taste,
        hero,
        rows: fallback.rows.slice(0, 2),
        starters: fallback.starters,
        generatedAt: new Date().toISOString(),
      };
    }

    if (rows.length < 4) {
      this.editorialFallback(
        base,
        used,
        state,
        likeProfile,
        passSeeds,
        passProfile,
        region,
        Math.min(2, MAX_ROWS - rows.length),
      ).forEach((row) => rows.push(row));
    }

    return {
      taste,
      hero,
      rows: rows.slice(0, MAX_ROWS),
      starters: this.starters(
        new Set([...exclude, ...used]),
        passSeeds,
        passProfile,
        region,
      ),
      generatedAt: new Date().toISOString(),
    };
  }

  recommend(
    likes: Film[],
    passes: Film[],
    watchlist: number[],
    region: string,
  ): RecommendationResponse {
    const passedIds = new Set(passes.map((film) => film.id));
    const cleanLikes = likes.filter((film) => !passedIds.has(film.id));
    const rated = new Set<number>();
    for (const film of cleanLikes) rated.add(film.id);
    for (const film of passes) rated.add(film.id);
    const saved = new Set(watchlist);
    const exclude = new Set<number>([...rated, ...saved]);
    const seedFeatures = this.selectSeeds(cleanLikes);
    const seedFranchiseYears = new Map<string, number>();

    for (const feature of seedFeatures) {
      const key = franchiseKey(feature.film);
      const year = feature.film.year ?? 0;
      if (!key || !year) continue;
      const current = seedFranchiseYears.get(key);
      if (current === undefined || year < current) {
        seedFranchiseYears.set(key, year);
      }
    }

    const base = this.features.filter((feature) => {
      if (rated.has(feature.film.id) || saved.has(feature.film.id)) return false;
      if (!this.eligible(feature)) return false;

      const key = franchiseKey(feature.film);
      const seedYear = key ? seedFranchiseYears.get(key) : undefined;
      if (seedYear && feature.film.year && feature.film.year < seedYear) {
        return false;
      }
      return true;
    });

    const seeds = seedFeatures.map((feature, index) =>
      this.seedIndex(feature, index),
    );
    const passFeatures = passes.map((film) => this.featureFor(film));
    const passSeeds = passFeatures.map((feature, index) =>
      this.seedIndex(feature, index),
    );
    const passProfile = this.buildProfile(passFeatures);
    const likeProfile = this.buildProfile(seedFeatures);

    if (!seeds.length) {
      return this.guestResponse(
        base,
        passes,
        passSeeds,
        passProfile,
        region,
        exclude,
      );
    }

    return this.personalResponse(
      base,
      cleanLikes,
      passes,
      seeds,
      passSeeds,
      passProfile,
      likeProfile,
      region,
      exclude,
    );
  }

  private eligible(feature: Feature): boolean {
    const film = feature.film;
    if (!film.posterPath) return false;
    if (!isReleased(film)) return false;
    if (film.voteCount < 150) return false;
    if (feature.quality < 0.24) return false;
    return true;
  }

  similar(film: Film, limit = 12): SimilarResponse {
    const target = this.featureFor(film);
    const targetSeed = this.seedIndex(target, 0);

    const pool: Scored[] = this.features
      .filter((feature) => feature.film.id !== film.id)
      .filter(
        (feature) =>
          isReleased(feature.film) &&
          feature.film.posterPath &&
          isEstablished(feature.film) &&
          feature.quality >= 0.32,
      )
      .map((feature) => {
        const evidence = this.matchFor(feature, targetSeed);
        const avail = this.availabilityScore(feature.film, "");
        const era =
          feature.year && target.year
            ? 1 - Math.min(1, Math.abs(feature.year - target.year) / 45)
            : 0.5;
        return {
          feature,
          matches: [evidence],
          best: evidence,
          bestSeed: targetSeed,
          fit: evidence.strength,
          penalty: 0,
          quality: feature.quality,
          fresh: feature.fresh,
          pop: feature.popularity,
          avail,
          era,
          confidence: feature.confidence,
          score:
            0.75 * evidence.strength +
            0.12 * feature.quality +
            0.05 * feature.fresh +
            0.04 * feature.popularity +
            0.04 * avail,
        };
      })
      .filter((scored) => scored.best?.anchored && scored.fit >= MIN_EVIDENCE)
      .sort((a, b) => b.score - a.score);

    const picked = this.select(
      pool,
      clamp(limit, 2, 24),
      new Set<number>(),
      this.createState(),
      this.limits({
        directors: 1,
        actors: 1,
        globalDirectors: 2,
        globalActors: 2,
        languages: 4,
      }),
    );

    return {
      picks: picked.map((scored) =>
        this.toPick(scored, target, scored.best, scored.fit),
      ),
    };
  }

  explain(film: Film, likes: Film[], passes: Film[]): ExplainResponse {
    const target = this.featureFor(film);
    const seedFeatures = this.selectSeeds(likes);
    if (!seedFeatures.length) {
      return { match: 0, reasons: [], because: null };
    }

    const seeds = seedFeatures.map((feature, index) =>
      this.seedIndex(feature, index),
    );
    const passFeatures = passes.map((pass) => this.featureFor(pass));
    const passSeeds = passFeatures.map((feature, index) =>
      this.seedIndex(feature, index),
    );
    const passProfile = this.buildProfile(passFeatures);
    const likeProfile = this.buildProfile(seedFeatures);

    const matches = seeds.map((seed) => this.matchFor(target, seed));
    const ranked = matches
      .map((evidence, index) => ({ evidence, seed: seeds[index] }))
      .filter(
        (entry) =>
          entry.evidence.anchored && entry.evidence.strength >= MIN_EVIDENCE,
      )
      .sort((a, b) => b.evidence.strength - a.evidence.strength);

    if (!ranked.length) {
      return { match: 0, reasons: [], because: null };
    }

    const best = ranked[0].evidence;
    const bestSeed = ranked[0].seed;

    let affinity = best.strength;
    if (ranked[1]) affinity += ranked[1].evidence.strength * 0.3;
    if (ranked[2]) affinity += ranked[2].evidence.strength * 0.12;
    affinity = clamp(affinity, 0, 0.95);

    const penalty = this.aversion(target, passSeeds, passProfile, likeProfile);
    const fit = clamp(affinity - penalty, 0, 0.95);

    const reasons: string[] = [];
    const add = (reason: string): void => {
      if (reason && !reasons.includes(reason)) reasons.push(reason);
    };

    if (best.director && bestSeed.feature.film.director) {
      add(
        `Another film from ${bestSeed.feature.film.director}, who made ${bestSeed.feature.film.title}.`,
      );
    }
    if (best.castLead || best.topCast >= 2) {
      const names = best.cast.slice(0, 2);
      add(
        best.castLead
          ? `${names[0]} leads again, as in ${bestSeed.feature.film.title}.`
          : `Also features ${names.join(" and ")}, from ${bestSeed.feature.film.title}.`,
      );
    }

    const keywords = best.keywords.slice(0, 2);
    if (keywords.length >= 2) {
      add(
        `Shares ${bestSeed.feature.film.title}'s ${keywords[0].name} and ${keywords[1].name} threads.`,
      );
    }

    if (best.language) {
      add(
        best.genres.length
          ? `Another ${languageName(best.language)} ${genreLabel(best.genres[0])}, in the vein of ${bestSeed.feature.film.title}.`
          : `Another ${languageName(best.language)} film in the vein of ${bestSeed.feature.film.title}.`,
      );
    }

    if (reasons.length < 4 && film.voteAverage >= 7.7 && film.voteCount >= 1_500) {
      add("One of the best-reviewed films in the catalogue.");
    }

    return {
      match: this.matchPercentage(fit),
      reasons: reasons.slice(0, 4),
      because: {
        id: bestSeed.feature.film.id,
        title: bestSeed.feature.film.title,
        reason: this.reasonFor(bestSeed.feature, best),
      },
    };
  }

  taste(likes: Film[], passes: Film[]): TasteProfile {
    return this.tastePayload(likes, passes);
  }
}
