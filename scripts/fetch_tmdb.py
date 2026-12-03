#!/usr/bin/env python3
"""Build Matinee's catalogue from TMDB.

Run from the repository root:

    npm run catalogue
    # or: python3 scripts/fetch_tmdb.py

TMDB_TOKEN is read from worker/.dev.vars, .dev.vars, or the environment. The
output is a static, compact catalogue used by both the Worker and the web
client. It deliberately contains only released films with real poster art.
"""

from __future__ import annotations

import concurrent.futures
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path

API = "https://api.themoviedb.org/3"
IMAGE_BASE = "https://image.tmdb.org/t/p"
TODAY = dt.date.today()
OUT = Path("web/public/data/catalogue.json")
META_OUT = Path("web/public/data/catalogue.meta.json")

REGIONS = ["US", "GB", "CA", "AU", "IN", "DE", "FR", "JP"]
GENRES = {
    28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime",
    99: "Documentary", 18: "Drama", 10751: "Family", 14: "Fantasy", 36: "History",
    27: "Horror", 10402: "Music", 9648: "Mystery", 10749: "Romance",
    878: "Science Fiction", 53: "Thriller", 10752: "War", 37: "Western",
}
LANGUAGES = ["ko", "ja", "fr", "es", "hi", "de", "it", "pt", "zh", "sv", "da", "ru", "tr", "th", "id", "pl", "nl"]


def token() -> str:
    value = os.environ.get("TMDB_TOKEN", "").strip()
    if value:
        return value
    for name in ("worker/.dev.vars", ".dev.vars"):
        path = Path(name)
        if path.exists():
            for line in path.read_text().splitlines():
                if line.startswith("TMDB_TOKEN="):
                    return line.split("=", 1)[1].strip()
    raise SystemExit(
        "TMDB_TOKEN is not set. Put it in worker/.dev.vars (or .dev.vars) or the environment."
    )


TOKEN = token()


def api(path: str, params: dict | None = None, retries: int = 5) -> dict:
    params = dict(params or {})
    params.setdefault("language", "en-US")
    url = f"{API}{path}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={
        "Authorization": f"Bearer {TOKEN}",
        "Accept": "application/json",
        "User-Agent": "matinee-catalogue/2.0",
    })
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(req, timeout=40) as response:
                return json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code in (429, 500, 502, 503, 504):
                wait = min(30, 2 ** attempt)
                print(f"  retry {exc.code} {path} in {wait}s", file=sys.stderr)
                time.sleep(wait)
                continue
            raise
        except (urllib.error.URLError, TimeoutError) as exc:
            wait = min(30, 2 ** attempt)
            print(f"  retry {exc} {path} in {wait}s", file=sys.stderr)
            time.sleep(wait)
    raise RuntimeError(f"TMDB request failed: {path}")


def collect() -> tuple[dict[int, set[str]], int]:
    seeds: dict[int, set[str]] = {}
    calls = 0

    def add(items, source):
        nonlocal calls
        calls += 1
        for item in items:
            if item.get("id"):
                seeds.setdefault(int(item["id"]), set()).add(source)

    lists = [
        ("/trending/movie/week", {}, "trending", range(1, 11)),
        ("/movie/popular", {}, "popular", range(1, 16)),
        ("/movie/top_rated", {}, "top", range(1, 16)),
        ("/movie/now_playing", {}, "now", range(1, 11)),
        ("/movie/upcoming", {}, "upcoming", range(1, 11)),
    ]
    for path, params, source, pages in lists:
        for page in pages:
            data = api(path, {**params, "page": page})
            add(data.get("results", []), source)
            print(f"seed {source} page {page}: {len(seeds)} films", file=sys.stderr)

    discover = [
        ("all-time popular", {"sort_by": "popularity.desc", "vote_count.gte": 100, "primary_release_date.gte": "1950-01-01", "primary_release_date.lte": str(TODAY)}, range(1, 41)),
        ("acclaimed", {"sort_by": "vote_average.desc", "vote_count.gte": 800, "primary_release_date.gte": "1950-01-01", "primary_release_date.lte": str(TODAY)}, range(1, 11)),
        ("recent 2024", {"sort_by": "popularity.desc", "vote_count.gte": 40, "primary_release_date.gte": "2024-01-01", "primary_release_date.lte": "2024-12-31"}, range(1, 6)),
        ("recent 2025", {"sort_by": "popularity.desc", "vote_count.gte": 40, "primary_release_date.gte": "2025-01-01", "primary_release_date.lte": "2025-12-31"}, range(1, 6)),
        ("recent 2026", {"sort_by": "popularity.desc", "vote_count.gte": 20, "primary_release_date.gte": "2026-01-01", "primary_release_date.lte": str(TODAY)}, range(1, 6)),
    ]
    for label, params, pages in discover:
        for page in pages:
            data = api("/discover/movie", {**params, "page": page, "include_adult": "false"})
            add(data.get("results", []), label)
            print(f"seed {label} page {page}: {len(seeds)} films", file=sys.stderr)

    for language in LANGUAGES:
        for page in (1, 2):
            data = api("/discover/movie", {
                "sort_by": "popularity.desc", "vote_count.gte": 50,
                "with_original_language": language,
                "primary_release_date.gte": "1970-01-01",
                "primary_release_date.lte": str(TODAY),
                "page": page, "include_adult": "false",
            })
            add(data.get("results", []), f"lang:{language}")
        print(f"seed language {language}: {len(seeds)} films", file=sys.stderr)

    for genre_id, genre in GENRES.items():
        data = api("/discover/movie", {
            "sort_by": "popularity.desc", "vote_count.gte": 200,
            "with_genres": genre_id,
            "primary_release_date.gte": "1980-01-01",
            "primary_release_date.lte": str(TODAY),
            "page": 1, "include_adult": "false",
        })
        add(data.get("results", []), f"genre:{genre}")
        print(f"seed genre {genre}: {len(seeds)} films", file=sys.stderr)

    return seeds, calls


def clean_title(value: str) -> str:
    value = re.sub(r"\s+", " ", value or "").strip()
    return value


def compact(detail: dict, providers: dict[int, dict]) -> dict | None:
    if detail.get("adult") or detail.get("video"):
        return None
    release = (detail.get("release_date") or "").strip()
    if not release:
        return None
    try:
        released = dt.date.fromisoformat(release)
    except ValueError:
        return None
    if released > TODAY or released.year < 1940:
        return None
    if not detail.get("poster_path"):
        return None
    overview = re.sub(r"\s+", " ", detail.get("overview") or "").strip()
    if len(overview) < 24:
        return None
    runtime = int(detail.get("runtime") or 0)
    if runtime <= 0 or runtime > 400:
        return None
    votes = int(detail.get("vote_count") or 0)
    if votes < 20:
        return None

    genres = [g["name"] for g in detail.get("genres", []) if g.get("name")]
    if not genres:
        return None

    crew = detail.get("credits", {}).get("crew", [])
    directors = [c["name"] for c in crew if c.get("job") == "Director" and c.get("name")]
    cast = [c["name"] for c in detail.get("credits", {}).get("cast", [])[:8] if c.get("name")]
    keywords = [k["name"] for k in detail.get("keywords", {}).get("keywords", [])[:14] if k.get("name")]

    trailer_key = None
    videos = detail.get("videos", {}).get("results", [])
    trailers = [v for v in videos if v.get("site") == "YouTube" and v.get("type") == "Trailer"]
    trailers.sort(key=lambda v: (not v.get("official", False), "official" not in (v.get("name") or "").lower()))
    if trailers:
        trailer_key = trailers[0].get("key")
    else:
        teasers = [v for v in videos if v.get("site") == "YouTube" and v.get("type") == "Teaser"]
        if teasers:
            trailer_key = teasers[0].get("key")

    watch = {}
    result = detail.get("watch/providers", {}).get("results", {})
    for region in REGIONS:
        entry = result.get(region)
        if not entry:
            continue
        region_watch = {}
        for key, short in (("flatrate", "f"), ("rent", "r"), ("buy", "b")):
            ids = []
            for provider in entry.get(key, []):
                pid = provider.get("provider_id")
                name = provider.get("provider_name")
                if not pid or not name:
                    continue
                providers.setdefault(pid, {"n": name, "l": provider.get("logo_path")})
                if pid not in ids:
                    ids.append(pid)
            if ids:
                region_watch[short] = sorted(ids)
        if region_watch:
            watch[region] = region_watch

    return {
        "id": int(detail["id"]),
        "title": clean_title(detail.get("title") or detail.get("original_title") or ""),
        "year": released.year,
        "releaseDate": release,
        "runtime": runtime,
        "overview": overview[:900],
        "tagline": re.sub(r"\s+", " ", detail.get("tagline") or "").strip()[:240],
        "genres": genres,
        "keywords": keywords,
        "director": directors[0] if directors else None,
        "cast": cast,
        "language": detail.get("original_language") or "en",
        "voteAverage": round(float(detail.get("vote_average") or 0), 3),
        "voteCount": votes,
        "popularity": round(float(detail.get("popularity") or 0), 3),
        "posterPath": detail.get("poster_path"),
        "backdropPath": detail.get("backdrop_path"),
        "trailerKey": trailer_key,
        "watch": watch,
    }


def main() -> None:
    print(f"TMDB catalogue build {TODAY}", file=sys.stderr)
    seeds, seed_calls = collect()
    print(f"\n{len(seeds)} unique films from {seed_calls} seed calls", file=sys.stderr)

    ids = sorted(seeds)
    providers: dict[int, dict] = {}
    films = []
    errors = 0

    def fetch(movie_id: int):
        return api(f"/movie/{movie_id}", {"append_to_response": "keywords,credits,watch/providers,videos"})

    started = time.time()
    with concurrent.futures.ThreadPoolExecutor(max_workers=16) as pool:
        futures = {pool.submit(fetch, movie_id): movie_id for movie_id in ids}
        for index, future in enumerate(concurrent.futures.as_completed(futures), 1):
            movie_id = futures[future]
            try:
                film = compact(future.result(), providers)
                if film:
                    films.append(film)
            except Exception as exc:  # keep going; one bad record should not sink a build
                errors += 1
                print(f"  failed {movie_id}: {exc}", file=sys.stderr)
            if index % 100 == 0 or index == len(ids):
                print(f"details {index}/{len(ids)} · kept {len(films)} · {time.time()-started:.0f}s", file=sys.stderr)

    films.sort(key=lambda f: (-f["popularity"], -f["voteCount"]))
    # A catalogue large enough to be varied but small enough to load instantly.
    if len(films) > 2600:
        core = films[:2200]
        remaining = films[2200:]
        # Preserve international and genre spread rather than only popularity.
        languages = Counter(f["language"] for f in core)
        for film in remaining:
            if len(core) >= 2600:
                break
            if languages[film["language"]] < 40:
                core.append(film)
                languages[film["language"]] += 1
        films = core

    payload = {
        "generatedAt": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "region": "US",
        "regions": REGIONS,
        "imageBase": IMAGE_BASE,
        "providers": providers,
        "count": len(films),
        "films": films,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
    META_OUT.write_text(json.dumps({
        "generatedAt": payload["generatedAt"],
        "count": len(films),
        "regions": REGIONS,
        "languages": dict(Counter(f["language"] for f in films).most_common()),
        "seedFilms": len(seeds),
        "errors": errors,
        "sizeBytes": OUT.stat().st_size,
    }, indent=2) + "\n")

    print(f"\nwrote {OUT} ({OUT.stat().st_size/1e6:.2f} MB), {len(films)} films, {errors} errors", file=sys.stderr)
    years = Counter(f["year"] // 10 * 10 for f in films)
    print("decades:", dict(sorted(years.items())), file=sys.stderr)
    print("top languages:", Counter(f["language"] for f in films).most_common(10), file=sys.stderr)


if __name__ == "__main__":
    main()
