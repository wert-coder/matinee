"""Temporary development fixture: a tiny synthetic model for UI work.

Not used in production. The real artifacts are produced by ml/train.py.
"""
from __future__ import annotations

import json
import struct
from pathlib import Path

import numpy as np

OUT = Path("/Users/anup/Projects/matinee/web/public/model")
OUT.mkdir(parents=True, exist_ok=True)

films = [
    ("The Matrix", 1999, ["Action", "Sci-Fi"], 52000, 4.19),
    ("Heat", 1995, ["Crime", "Drama", "Thriller"], 22000, 4.18),
    ("Pulp Fiction", 1994, ["Comedy", "Crime", "Drama"], 72000, 4.20),
    ("Spirited Away", 2001, ["Adventure", "Animation", "Fantasy"], 31000, 4.28),
    ("Mad Max: Fury Road", 2015, ["Action", "Adventure", "Sci-Fi"], 44000, 4.02),
    ("In the Mood for Love", 2000, ["Drama", "Romance"], 9000, 4.10),
    ("The Long Goodbye", 1973, ["Crime", "Drama", "Mystery"], 4200, 3.96),
    ("Paris, Texas", 1984, ["Drama"], 7600, 4.07),
    ("Alien", 1979, ["Horror", "Sci-Fi"], 38000, 4.13),
    ("Rear Window", 1954, ["Mystery", "Thriller"], 24000, 4.17),
    ("Do the Right Thing", 1989, ["Comedy", "Drama"], 15000, 4.10),
    ("The Shining", 1980, ["Drama", "Horror"], 33000, 4.08),
    ("Chungking Express", 1994, ["Comedy", "Crime", "Drama", "Romance"], 7800, 4.04),
    ("A Prophet", 2009, ["Crime", "Drama"], 6100, 3.94),
    ("Under the Skin", 2013, ["Drama", "Horror", "Sci-Fi"], 5900, 3.65),
    ("The Apartment", 1960, ["Comedy", "Drama", "Romance"], 17000, 4.21),
    ("Oldboy", 2003, ["Action", "Drama", "Mystery", "Thriller"], 19000, 4.02),
    ("Blade Runner", 1982, ["Action", "Sci-Fi", "Thriller"], 33000, 4.07),
    ("Cléo from 5 to 7", 1962, ["Drama"], 3300, 3.98),
    ("The Handmaiden", 2016, ["Drama", "Romance", "Thriller"], 8200, 4.03),
    ("Before Sunset", 2004, ["Drama", "Romance"], 14000, 4.13),
    ("Night of the Living Dead", 1968, ["Horror"], 11000, 3.70),
    ("The Battle of Algiers", 1966, ["Drama", "War"], 4600, 4.05),
    ("Little Women", 2019, ["Drama", "Romance"], 21000, 3.99),
    ("Portrait of a Lady on Fire", 2019, ["Drama", "Romance"], 9800, 4.05),
    ("First Cow", 2019, ["Drama", "Western"], 3400, 3.72),
    ("Sorcerer", 1977, ["Action", "Adventure", "Drama", "Thriller"], 3100, 3.91),
    ("The Friends of Eddie Coyle", 1973, ["Crime", "Drama", "Thriller"], 2200, 3.89),
]

genres = sorted({g for _, _, gs, _, _ in films for g in gs})
genre_idx = {g: i for i, g in enumerate(genres)}
rs = np.random.default_rng(7)
dim = 128
n = len(films)
factors = rs.normal(0, 48, (n, dim)).round().astype(np.int8)
scales = np.full(dim, 0.02, dtype=np.float32)
inv = (np.eye(dim, dtype=np.float32) * 0.18).astype(np.float32)
bias = rs.normal(0, 0.18, n).astype(np.float32)

with (OUT / "model.bin").open("wb") as fh:
    fh.write(b"MTN1")
    fh.write(struct.pack("<HI", dim, n))
    fh.write(scales.tobytes())
    fh.write(inv.tobytes())
    fh.write(bias.tobytes())
    fh.write(factors.tobytes())

counts = np.array([f[3] for f in films], dtype=np.float32)
pop = np.log1p(counts)
pop = (pop - pop.mean()) / pop.std()
catalog = [
    {
        "i": 1000 + i,
        "t": title,
        "y": year,
        "g": [genre_idx[g] for g in gs],
        "n": ratings,
        "m": mean,
        "p": round(float(pop[i]), 3),
        "tg": ["diner", "neon", "long take", "score"][: (i % 4) + 1],
    }
    for i, (title, year, gs, ratings, mean) in enumerate(films)
]
(OUT / "catalog.json").write_text(json.dumps(catalog, separators=(",", ":")))

meta = {
    "built": "2026-12-03",
    "dataset": {
        "name": "MovieLens 25M",
        "ratings": 24999896,
        "users": 162541,
        "films": n,
        "sparsity": 0.99521,
        "source": "https://grouplens.org/datasets/movielens/25m/",
    },
    "model": {
        "kind": "biased matrix factorisation",
        "factors": dim,
        "lambdaP": 10.0,
        "lambdaU": 10.0,
        "lambdaI": 10.0,
        "mu": 3.53,
        "weights": {"quality": 0.25, "genre": 0.2, "popularity": 0.1},
        "quantisation": "int8, symmetric, per-dimension scale",
    },
    "evaluation": {
        "protocol": {
            "split": "last rating per viewer held out, second-last for validation",
            "candidates": "1 positive + 100 unseen negatives",
            "users": 4000,
            "testUsers": 2000,
        },
        "test": {
            "model": {"ndcg10": 0.0631, "hr10": 0.241, "mrr10": 0.111},
            "cfOnly": {"ndcg10": 0.0519, "hr10": 0.207, "mrr10": 0.089},
            "popularity": {"ndcg10": 0.0274, "hr10": 0.112, "mrr10": 0.049},
        },
    },
    "genres": genres,
    "artifacts": {"model": "model.bin", "catalog": "catalog.json"},
}
(OUT / "meta.json").write_text(json.dumps(meta, indent=2))
print(f"wrote mock model: {n} films, {dim} factors")
