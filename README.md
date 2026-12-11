# Matinee

Film discovery that learns from what you love.

Love one film and Matinee builds a current, personal feed: real posters, a plain-language
reason for every personal pick, and streaming options where they exist. No quiz, no chatbot, no
five-film gate.

**Live:** [matinee.wert-coder.workers.dev](https://matinee.wert-coder.workers.dev)

![Matinee Discover](docs/01-discover.png)

## What it does

- **Starts instantly.** Guest mode works from the first heart. One loved film is enough to
  give the feed a direction; every tap after that sharpens it. If no candidate clears the
  evidence bar, Matinee says so instead of forcing a genre-only match.
- **Responds visibly.** Love, “Not for me,” and the watchlist all change the next feed. The
  reason under a personal pick names the actual signal it shares with a film you loved.
- **Uses a current catalogue.** Recommendations come from TMDB, not a frozen research dataset.
  The bundled catalogue currently holds 1,808 released films, including recent releases.
- **Shows the whole decision.** Film pages show the match score and shared signals when there is
  enough evidence, plus cast and crew, a trailer when one exists, and streaming options for the
  region you select (eight regions are supported).
- **Keeps the page first-party.** Posters and provider logos are proxied through the Worker.
  Trailers open on YouTube only after you choose one. No analytics or advertising scripts load.
- **Keeps accounts optional.** Guests stay in `localStorage`. An email/password account syncs
  ratings and the watchlist through Cloudflare D1.

![The shape of your taste](docs/04-taste.png)

## How recommendations work

Matinee is a content-based recommender with a legible scoring path.

1. **A film becomes weighted signals.** Genres, keywords, director, principal cast, decade,
   language, and runtime bucket. Keywords are weighted by rarity, so “slow-burn neo-noir” carries
   more evidence than “drama.”
2. **Each loved film becomes a seed.** Matinee compares every candidate against each seed,
   anchors it to the strongest shared evidence, and blends in smaller contributions from the next
   two. A pick needs a real anchor: the same director, a shared lead or top-billed cast member, two
   or more specific keywords plus a shared genre, a rare keyword plus genre and shared non-English
   language, or multiple top-cast names. Supporting-cast matches and genre-only matches never
   qualify.
3. **Candidates are ranked, then rows are built.** The score blends anchored evidence (after an
   aversion penalty for passed-film signals), rating quality, freshness, streaming availability,
   popularity, era, and confidence. “More like …” rows follow one loved film; general rows require
   enough evidence and an established audience. Director, actor, and franchise caps are hard
   limits, even when a row is short.
4. **Reasons are generated from the winning evidence.** A director, a shared lead or top-billed
   actor, a pair of specific keywords, or a rare keyword within a shared language and genre. If
   the evidence is too thin, the app says so and shows at most two clearly labelled editorial
   rows instead of inventing a reason.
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
| Accounts | Cloudflare D1, cookie sessions, versioned PBKDF2-SHA256 hashes |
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
npm test            # recommender, surprise, format, and API tests (build first)
npm run test:ui     # Playwright browser smoke test (build first)
npm run db:local    # apply worker/schema.sql to local D1
npm run screens     # regenerate docs screenshots (run the app first)
npm run catalogue   # rebuild catalogue.json and catalogue.meta.json from TMDB
```

Run `npx playwright install chromium` once before the browser tests or screenshots. The API and
UI suites start their own Worker on a free port with an isolated D1 database, so they never touch
your development data. CI installs Chromium and runs the typecheck plus both test commands before
a deploy.

## The catalogue

`scripts/fetch_tmdb.py` collects weekly trends, popular and top-rated pages, now-playing and
upcoming releases, and a broad discover sweep. For each film it pulls details, credits, keywords,
trailer, and watch providers for US, GB, CA, AU, IN, DE, FR, JP. The output is a compact static
catalogue plus a metadata file used by the Worker and the web client. The last build produced
1,808 films with zero errors at about 2.4 MB.

The app does not need the TMDB API at runtime for the bundled catalogue. Live TMDB is used as a
fallback for search results and film pages outside the catalogue. Posters and provider logos are
proxied through the Worker, with generated fallbacks when an image cannot be loaded.

Refresh it with:

```bash
npm run catalogue
npm run build
```

Streaming availability changes often; rebuild the catalogue when “where to watch” matters.

## Accounts and data

Guest state lives under `matinee.v2` in `localStorage`. Creating an account merges the guest
ratings and watchlist into D1, then restores them with an opaque session cookie: a random token
whose SHA-256 hash is stored in D1. An account stores the email address you enter, a salted
password hash, and the films you rate or save. Passwords are hashed with versioned PBKDF2-SHA256
at 100,000 iterations — the production Workers Web Crypto ceiling — and a per-user salt; hashes
from older builds are upgraded on the next successful sign-in. Login, signup, and account
deletion are rate limited per client address. Signing out clears account-owned taste from the
browser; if the sign-out request fails, the account stays signed in rather than showing a guest
profile over a live session.

Matinee does not write account emails or client addresses to its application logs. Cloudflare
Workers invocation logs are disabled in `worker/wrangler.jsonc`, so request headers and client
IPs are not retained there; custom logs only record fixed event names, public TMDB paths, and
status codes. Artwork is proxied through the Worker and trailers are outbound links, so the page
does not request TMDB images or embed YouTube directly.

Unsent rating and watchlist changes are queued in `matinee.v2`. If a session expires before they
sync, Matinee keeps those changes on the device and asks you to sign back in to the same account
to replay them. Signing out, or choosing the discard option after expiry, removes them.

The account dialog can download a JSON export of ratings, watchlist, and the account email, or
permanently delete the account after confirming the password. There is no email verification,
analytics, or advertising script.

The schema is in [`worker/schema.sql`](worker/schema.sql):

```bash
npm run db:local    # local development
npm run db:remote   # production D1
```

## Deploying

The Worker and static assets deploy together. Pushes to `main` deploy automatically through
GitHub Actions; the manual sequence below is for the first setup or a local deploy.

```bash
npx wrangler login
npx wrangler d1 create matinee-db    # first deploy only
npm run db:remote

npx wrangler secret put TMDB_TOKEN -c worker/wrangler.jsonc
npm run deploy
```

A fresh clone must copy the new database's `database_id` into `worker/wrangler.jsonc` before the
schema or deploy steps. If you rename the database, also update `database_name` and the
`matinee-db` reference in `.github/workflows/deploy.yml`.

The GitHub Actions workflow runs typecheck, build, the unit/API suites, and the Playwright smoke
test, applies the idempotent D1 schema, syncs the TMDB token, then deploys with Wrangler. Add
these repository secrets to enable it:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `TMDB_TOKEN` (optional, enables live TMDB fallback)

Without the Cloudflare secrets the workflow still runs the checks and tests, then skips
deployment. If `TMDB_TOKEN` is absent, the deploy skips the secret update; an existing Worker
token is left unchanged.

## Project layout

```text
web/src/              React app, store, pages, components, styles
web/public/data/      Bundled catalogue and metadata
worker/src/           API routes, recommender, D1 auth
worker/schema.sql     D1 tables and indexes
tests/                Recommender invariants, API, and Playwright smoke tests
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
