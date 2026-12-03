#!/usr/bin/env python3
"""Turn MovieLens 25M into a clean catalogue and a time-based train/val/test split.

We keep films with at least 100 ratings and viewers with at least 10 ratings.
Each viewer's most recent rating becomes the test case, the one before it the
validation case, and everything older is training data.

Outputs (under data/processed/):
  catalog.json  - films in a compact display-ready shape, aligned to item_ids
  splits.npz    - train / val / test index arrays
  stats.json    - counts used by the API and the UI
"""

from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "ml-25m"
OUT = ROOT / "data" / "processed"

MIN_ITEM_RATINGS = 100
MIN_USER_RATINGS = 10
TOP_TAGS = 4
TAG_MIN_RELEVANCE = 0.40

GENRE_ALIASES = {
    "sci-fi": "Science Fiction",
    "film-noir": "Film Noir",
}


def clean_title(raw: str) -> tuple[str, int | None]:
    raw = raw.strip()
    match = re.search(r"\s*\((\d{4})\)\s*$", raw)
    year = int(match.group(1)) if match else None
    title = raw[: match.start()].strip() if match else raw

    # MovieLens appends alternate-language titles and a.k.a. names in
    # parentheses before the year. They make the typographic plates unwieldy
    # and add nothing to search, so strip them.
    while True:
        alternate = re.search(r"\s*\([^()]*\)\s*$", title)
        if not alternate:
            break
        title = title[: alternate.start()].strip()

    for article in ("The", "A", "An"):
        suffix = f", {article}"
        if title.endswith(suffix):
            title = f"{article} {title[: -len(suffix)]}"
            break

    return title, year


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)

    print("reading ratings and movies...", flush=True)
    ratings = pd.read_csv(
        RAW / "ratings.csv",
        dtype={
            "userId": np.int32,
            "movieId": np.int32,
            "rating": np.float32,
            "timestamp": np.int64,
        },
    )
    movies = pd.read_csv(
        RAW / "movies.csv",
        dtype={"movieId": np.int32, "title": str, "genres": str},
    ).drop_duplicates("movieId")

    print(f"  {len(ratings):,} ratings / {len(movies):,} films", flush=True)

    counts = ratings.groupby("movieId", sort=False).size()
    item_ids = np.sort(counts[counts >= MIN_ITEM_RATINGS].index.to_numpy(dtype=np.int32))
    ratings = ratings[ratings["movieId"].isin(item_ids)]

    user_counts = ratings.groupby("userId", sort=False).size()
    user_ids = np.sort(
        user_counts[user_counts >= MIN_USER_RATINGS].index.to_numpy(dtype=np.int32)
    )
    ratings = ratings[ratings["userId"].isin(user_ids)]

    # Dropping inactive viewers can push a handful of films below the threshold.
    counts = ratings.groupby("movieId", sort=False).size()
    item_ids = np.sort(counts[counts >= MIN_ITEM_RATINGS].index.to_numpy(dtype=np.int32))
    ratings = ratings[ratings["movieId"].isin(item_ids)]

    user_counts = ratings.groupby("userId", sort=False).size()
    user_ids = np.sort(
        user_counts[user_counts >= MIN_USER_RATINGS].index.to_numpy(dtype=np.int32)
    )
    ratings = ratings[ratings["userId"].isin(user_ids)]

    print(
        f"kept {len(ratings):,} ratings, {len(user_ids):,} viewers, "
        f"{len(item_ids):,} films",
        flush=True,
    )

    # Movie metadata, in the same order as item_ids.
    meta = movies.set_index("movieId").reindex(item_ids)
    if meta["title"].isna().any():
        raise SystemExit("missing movie metadata for some retained ratings")

    genres = sorted(
        {
            GENRE_ALIASES.get(g.strip().lower(), g.strip())
            for joined in meta["genres"].fillna("")
            for g in joined.split("|")
            if g.strip() and g.strip() != "(no genres listed)"
        }
    )
    genre_index = {g: i for i, g in enumerate(genres)}
    per_movie_genres: list[list[int]] = []
    for joined in meta["genres"].fillna(""):
        ids = [
            genre_index[GENRE_ALIASES.get(g.strip().lower(), g.strip())]
            for g in joined.split("|")
            if g.strip() and g.strip() != "(no genres listed)"
        ]
        per_movie_genres.append(ids)

    item_stats = ratings.groupby("movieId", sort=False)["rating"].agg(["count", "mean"])
    item_stats = item_stats.reindex(item_ids)
    item_counts = item_stats["count"].to_numpy(dtype=np.int32)
    item_means = item_stats["mean"].to_numpy(dtype=np.float32)
    popularity = np.log1p(item_counts)
    popularity = (popularity - popularity.mean()) / (popularity.std() + 1e-9)

    # Genome tags make the typographic cards more useful than genre alone.
    print("picking genome tags...", flush=True)
    tags_by_movie: dict[int, list[str]] = {int(mid): [] for mid in item_ids}
    try:
        tag_names = pd.read_csv(
            RAW / "genome-tags.csv", dtype={"tagId": np.int32, "tag": str}
        ).set_index("tagId")["tag"]
        genome = pd.read_csv(
            RAW / "genome-scores.csv",
            dtype={"movieId": np.int32, "tagId": np.int32, "relevance": np.float32},
        )
        genome = genome[genome["movieId"].isin(item_ids)]
        genome = genome[genome["relevance"] >= TAG_MIN_RELEVANCE]
        genome["tag"] = genome["tagId"].map(tag_names)
        genome = genome.dropna(subset=["tag"])
        genome = genome.sort_values(
            ["movieId", "relevance"], ascending=[True, False], kind="mergesort"
        )

        genre_words = {g.lower() for g in genres}
        for mid, group in genome.groupby("movieId", sort=False):
            picked: list[str] = []
            for tag in group["tag"].head(18):
                tag = str(tag).strip()
                low = tag.lower()
                if low in genre_words or low in {"movie", "film", "music"}:
                    continue
                if tag in picked:
                    continue
                picked.append(tag)
                if len(picked) == TOP_TAGS:
                    break
            tags_by_movie[int(mid)] = picked
    except FileNotFoundError:
        print("  genome files missing, continuing without tags", flush=True)

    tagless = sum(1 for v in tags_by_movie.values() if not v)
    print(f"  tagged {len(tags_by_movie) - tagless:,} films, {tagless:,} untagged", flush=True)

    # Time-based split, strictly per viewer.
    print("splitting...", flush=True)
    ratings = ratings.sort_values(
        ["userId", "timestamp", "movieId"], kind="mergesort"
    ).reset_index(drop=True)
    from_end = ratings.groupby("userId", sort=False).cumcount(ascending=False)
    is_test = from_end == 0
    is_val = from_end == 1
    is_train = from_end >= 2

    uid_map = {int(mid): i for i, mid in enumerate(user_ids)}
    iid_map = {int(mid): i for i, mid in enumerate(item_ids)}
    user_index = ratings["userId"].map(uid_map).to_numpy(dtype=np.int32)
    item_index = ratings["movieId"].map(iid_map).to_numpy(dtype=np.int32)
    rating_values = ratings["rating"].to_numpy(dtype=np.float32)

    splits = {
        "user_ids": user_ids,
        "item_ids": item_ids,
        "train_user": user_index[is_train.to_numpy()],
        "train_item": item_index[is_train.to_numpy()],
        "train_rating": rating_values[is_train.to_numpy()],
        "val_user": user_index[is_val.to_numpy()],
        "val_item": item_index[is_val.to_numpy()],
        "val_rating": rating_values[is_val.to_numpy()],
        "test_user": user_index[is_test.to_numpy()],
        "test_item": item_index[is_test.to_numpy()],
        "test_rating": rating_values[is_test.to_numpy()],
    }
    np.savez(OUT / "splits.npz", **splits)

    catalog = []
    for idx, mid in enumerate(item_ids):
        title, year = clean_title(str(meta.iloc[idx]["title"]))
        catalog.append(
            {
                "i": int(mid),
                "t": title,
                "y": year,
                "g": per_movie_genres[idx],
                "n": int(item_counts[idx]),
                "m": round(float(item_means[idx]), 2),
                "p": round(float(popularity[idx]), 3),
                "tg": tags_by_movie.get(int(mid), []),
            }
        )

    (OUT / "catalog.json").write_text(
        json.dumps(catalog, ensure_ascii=False, separators=(",", ":"))
    )

    stats = {
        "ratings": int(len(ratings)),
        "trainRatings": int(is_train.sum()),
        "valRatings": int(is_val.sum()),
        "testRatings": int(is_test.sum()),
        "users": int(len(user_ids)),
        "films": int(len(item_ids)),
        "genres": genres,
        "sparsity": round(
            1.0 - len(ratings) / (len(user_ids) * len(item_ids)), 5
        ),
        "built": pd.Timestamp.now(tz="UTC").strftime("%Y-%m-%d"),
    }
    (OUT / "stats.json").write_text(json.dumps(stats, indent=2))

    print(
        f"split: {stats['trainRatings']:,} train / {stats['valRatings']:,} val / "
        f"{stats['testRatings']:,} test",
        flush=True,
    )
    top = ratings.groupby("movieId", sort=False)["rating"].agg(["count", "mean"])
    top = top.reindex(item_ids).sort_values("count", ascending=False).head(8)
    print("most-rated:", ", ".join(str(mid) for mid in top.index))
    print(f"wrote {OUT}", flush=True)


if __name__ == "__main__":
    main()
