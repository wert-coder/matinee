# Matinee

Film discovery that learns from what you love.

Love one film and Matinee builds a current, personal feed: real posters, a plain-language
reason for every pick, and where to stream it. No quiz, no chatbot, no five-film gate.

**Live:** [matinee.wert-coder.workers.dev](https://matinee.wert-coder.workers.dev)

![Matinee Discover](docs/01-discover.png)

## What it does

- **Starts instantly.** Guest mode works from the first heart. One loved film is enough to
  give the feed a direction; every tap after that sharpens it.
- **Responds visibly.** Love, “Not for me,” and the watchlist all change the next feed. The
  reason under a pick names the actual signal it shares with a film you loved.
- **Uses a current catalogue.** Recommendations come from TMDB, not a frozen research dataset.
  The bundled catalogue currently holds 1,808 released films, including recent releases.
- **Shows the whole decision.** Every film page has a match score, shared signals, cast and crew,
  trailer, and streaming options for eight regions.
- **Keeps accounts optional.** Guests stay in `localStorage`. An email/password account syncs
  ratings and the watchlist through Cloudflare D1.

![The shape of your taste](docs/04-taste.png)

## How recommendations work

Matinee is a content-based recommender with a legible scoring path.

1. **A film becomes weighted signals.** Genres, keywords, director, principal cast, decade,
   language, and runtime bucket. Keywords are weighted by rarity, so “slow-burn neo-noir” carries
   more evidence than “drama.”
2. **Each loved film becomes a seed.** Matinee compares every candidate against each seed and
   keeps the strongest shared evidence. A pick needs a real anchor: the same director, a shared
   lead or top-billed cast member, two or more specific keywords plus a shared genre, a rare
   keyword plus genre and shared non-English language, or multiple top-cast names. Supporting-cast
   matches and genre-only matches never qualify.
3. **Candidates are ranked, then rows are built.** The score blends evidence strength, rating
   quality, freshness, streaming availability, popularity, and confidence. “More like …” rows
   follow one loved film; general rows require enough evidence and an established audience.
   Director, actor, and franchise caps are hard limits, even when a row is short.
4. **Reasons are generated from the winning evidence.** A director, a lead actor, a pair of
   keywords, or a shared language. If the evidence is too thin, the app says so and shows a
   clearly labelled editorial shelf instead of inventing a reason.
5. **Feedback changes the next feed.** Loved films add evidence; passed films subtract it and are
   excluded. The watchlist is excluded too. The film page explains the same evidence when there
   is enough of it.

There is no collaborative filtering and no “people like you” layer. The only behavioural input
is the ratings and watchlist you create.

## Stack

| Layer | Choice |
| --- | --- |
| Web | React 19, Vite, TypeScript, hand-written CSS |
| API | Cloudflare Worker, Workers Assets, TypeScript |
| Accounts | Cloudflare D1, cookie sessions, PBKDF2 password hashes |
| Catalogue | TMDB API, with JustWatch availability supplied through TMDB |
| Type | Instrument Sans, Inter, IBM Plex Mono via Fontsource |

## Local development

Requirements: Node 24+, npm, and Python 3.10+ only if you want to rebuild the catalogue.

```bash
npm install
cp .dev.vars.example worker/.dev.vars   # add a TMDB API read token
npm run db:local                         # create the local D1 tables
npm run dev
```

`npm run dev` builds the production bundle and starts:

- the Worker API on `http://127.0.0.1:8787`, serving the built SPA and all deep links;
- Vite on `http://localhost:5173` with hot reload and an `/api` proxy.

Use port 5173 while editing the interface, or port 8787 to test the same bundle that deploys.
The TMDB token is only needed for live search, films outside the bundled catalogue, and catalogue
refreshes. Guest ratings, browsing, and recommendations work without it.

### Useful commands

```bash
npm run check       # typecheck the web app and Worker
npm run build       # typecheck and build to dist/
npm run db:local    # apply worker/schema.sql to local D1
npm run screens     # regenerate docs screenshots (run the app first)
npm run catalogue   # rebuild web/public/data/catalogue.json from TMDB
```

## The catalogue

`scripts/fetch_tmdb.py` collects weekly trends, popular and top-rated pages, now-playing and
upcoming releases, and a broad discover sweep. For each film it pulls details, credits, keywords,
trailer, and watch providers for US, GB, CA, AU, IN, DE, FR, JP. The output is a compact static
JSON file used by the Worker and the web client. The last build produced 1,808 films with zero
errors at about 2.4 MB.

The app does not need TMDB at runtime for the bundled catalogue. Live TMDB is used as a fallback
for search results and film pages outside the catalogue.

Refresh it with:

```bash
npm run catalogue
npm run build
```

Streaming availability changes often; rebuild the catalogue when “where to watch” matters.

## Accounts and data

Guest state lives under `matinee.v2` in `localStorage`. Creating an account merges the guest
ratings and watchlist into D1, then restores them with a signed session cookie. Passwords are
hashed with PBKDF2-SHA256 and a per-user salt. There is no email verification, analytics, or
advertising script.

The schema is in [`worker/schema.sql`](worker/schema.sql):

```bash
npm run db:local    # local development
npm run db:remote   # production D1
```

## Deploying

The Worker and static assets deploy together.

```bash
npx wrangler login
npm run db:remote

npx wrangler secret put TMDB_TOKEN -c worker/wrangler.jsonc
npm run deploy
```

If you create a new D1 database, update `database_id` in `worker/wrangler.jsonc` first.

The GitHub Actions workflow runs typecheck and build, applies the idempotent D1 schema, syncs an
optional TMDB token, then deploys with Wrangler. Add these repository secrets to enable it:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `TMDB_TOKEN` (optional, enables live TMDB fallback)

Without the Cloudflare secrets the workflow stops after the build and skips deployment.

## Project layout

```text
web/src/              React app, store, pages, components, styles
web/public/data/      Bundled catalogue and metadata
worker/src/           API routes, recommender, D1 auth
worker/schema.sql     D1 tables and indexes
scripts/              TMDB catalogue builder, social card, screenshots
docs/                 Product screenshots used by this README
```

## More screens

| Browse | Film |
| --- | --- |
| ![Browse](docs/02-browse.png) | ![Film detail](docs/03-film.png) |

| Mobile discover | Mobile film |
| --- | --- |
| ![Mobile discover](docs/08-mobile-discover.png) | ![Mobile film](docs/09-mobile-film.png) |

## Data and licence

Code is MIT licensed. Film metadata, posters, and streaming availability come from
[TMDB](https://www.themoviedb.org/) and JustWatch via TMDB. This product uses the TMDB API but is
not endorsed or certified by TMDB. Poster art remains the property of the respective rights
holders. Matinee is not affiliated with TMDB, JustWatch, or any streaming service.
