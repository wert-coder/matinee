#!/usr/bin/env python3
"""Quick offline inspection of rankings for a hand-written taste profile.

Usage: python ml/inspect.py
"""
from __future__ import annotations

import json
import struct
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
MODEL = ROOT / "web" / "public" / "model"

meta = json.loads((MODEL / "meta.json").read_text())
catalog = json.loads((MODEL / "catalog.json").read_text())
raw = (MODEL / "model.bin").read_bytes()
dim, count = struct.unpack("<HI", raw[4:10])
off = 10
scales = np.frombuffer(raw, "<f4", dim, off); off += dim * 4
inv = np.frombuffer(raw, "<f4", dim * dim, off).reshape(dim, dim); off += dim * dim * 4
bias = np.frombuffer(raw, "<f4", count, off); off += count * 4
q = np.frombuffer(raw, "i1", count * dim, off).reshape(count, dim).astype(np.float32)
factors = q * scales
by_id = {m["i"]: idx for idx, m in enumerate(catalog)}
genres = meta["genres"]
n_genres = len(genres)
genre_matrix = np.zeros((count, n_genres), np.float32)
for idx, m in enumerate(catalog):
    if m["g"]:
        genre_matrix[idx, m["g"]] = 1.0
genre_matrix /= np.maximum(genre_matrix.sum(1, keepdims=True), 1)

profiles = {
    "arthouse": [("In the Mood for Love", 4144, 5), ("Chungking Express", 123, 5), ("Stalker", 1232, 5), ("Paris, Texas", 1305, 5), ("Cléo from 5 to 7", 3645, 5)],
    "mainstream": [("The Matrix", 2571, 5), ("Heat", 6, 5), ("Pulp Fiction", 296, 5), ("Spirited Away", 5618, 5)],
    "comedy": [("Toy Story", 1, 5), ("Monty Python and the Holy Grail", 293, 5), ("The Big Lebowski", 3948, 5), ("Groundhog Day", 1201, 5), ("When Harry Met Sally...", 4016, 5)],
}


def z(x):
    return (x - x.mean()) / (x.std() + 1e-9)


for name, entries in profiles.items():
    ids = [e[1] for e in entries if e[1] in by_id]
    items = np.array([by_id[i] for i in ids], np.int32)
    ratings = np.array([e[2] for e in entries if e[1] in by_id], np.float32)
    user_mean = float(ratings.mean())
    residual = ratings - meta["model"]["mu"] - bias[items]
    user_bias = float(residual.sum() / (10.0 + len(ratings)))
    residual = ratings - meta["model"]["mu"] - user_bias - bias[items]
    profile = inv @ (factors[items].T @ residual)

    affinity = factors @ profile
    genre_aff = np.zeros(n_genres, np.float32)
    sums = np.zeros(n_genres, np.float64)
    counts = np.zeros(n_genres, np.float64)
    for idx, rating in zip(items, ratings):
        for g in catalog[idx]["g"]:
            sums[g] += rating - user_mean
            counts[g] += 1
    genre_aff = sums / (counts + 8.0)
    genre_score = genre_matrix @ genre_aff
    personal = z(affinity)
    quality = z(bias)
    genre_z = z(genre_score)
    pop = np.array([m["p"] for m in catalog], np.float32)

    exclude = set(items)
    print(f"\n=== {name} ===")
    for label, weights in [
        ("personal only", (1, 0, 0, 0)),
        ("taste blend", (1, 0.3, 0.3, 0.5)),
        ("balanced", (1, 0.4, 0.5, 1.0)),
        ("validated", (1, 1.0, 2.0, 10.0)),
    ]:
        score = weights[0] * personal + weights[1] * quality + weights[2] * genre_z + weights[3] * pop
        order = np.argsort(-score)
        picks = [int(i) for i in order if int(i) not in exclude][:10]
        print(f"-- {label} {weights}")
        for i in picks:
            print(f"   {catalog[i]['t']} ({catalog[i]['y']})  pfit {personal[i]:+.2f} pop {pop[i]:+.2f}")
