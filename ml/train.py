#!/usr/bin/env python3
"""Train, evaluate, and export Matinee's recommender.

Model
-----
Biased matrix factorisation on explicit ratings. After subtracting the global
mean and regularised user/item biases we factor the residual matrix with a
randomised SVD (128 factors). A new viewer is folded in by solving a ridge
regression against the item factors:

    p_u = (Q^T Q + lambda I)^-1 Q^T r_u

Ranking blends the personal fit (Q p_u), item quality (bias), genre affinity,
and a popularity prior. The blend weights are selected on a validation split;
metrics below come from a disjoint test set.

Outputs (under web/public/model/):
  model.bin     - int8 item factors, per-dimension scales, A^-1, item biases
  catalog.json  - ordered exactly like the factor rows
  meta.json     - dataset stats, metrics, weights, genres
"""

from __future__ import annotations

import gc
import json
import struct
import time
from pathlib import Path

import numpy as np
from scipy import sparse

ROOT = Path(__file__).resolve().parents[1]
PROCESSED = ROOT / "data" / "processed"
OUT = ROOT / "web" / "public" / "model"

DIM = 128
OVERSAMPLES = 20
POWER_ITER = 2
SEED = 42

LAMBDA_P = 10.0
LAMBDA_U = 10.0
LAMBDA_I = 10.0
BIAS_ITERS = 3
MIN_TRAIN_FOR_EVAL = 20
EVAL_USERS = 4000
EVAL_TUNE_USERS = 1000
EVAL_BATCH = 128
GENRE_SHRINK = 8.0

# Weights are relative to the personal-fit coefficient, which serving fixes at
# 1.0. Tuning and serving both rank the entire eligible catalogue.
GRID_QUALITY = (0.0, 0.10, 0.25, 0.40)
GRID_GENRE = (0.0, 0.10, 0.20, 0.40)
GRID_POPULARITY = (0.0, 0.25, 0.50, 0.75, 1.00)

rng = np.random.default_rng(SEED)


def log(message: str) -> None:
    print(f"[{time.strftime('%H:%M:%S')}] {message}", flush=True)


def zscore(x: np.ndarray) -> np.ndarray:
    std = float(x.std())
    if std < 1e-9:
        return np.zeros_like(x)
    return (x - float(x.mean())) / std


def fit_biases(
    users: np.ndarray,
    items: np.ndarray,
    ratings: np.ndarray,
    n_users: int,
    n_items: int,
    mu: float,
) -> tuple[np.ndarray, np.ndarray]:
    user_bias = np.zeros(n_users, dtype=np.float64)
    item_bias = np.zeros(n_items, dtype=np.float64)
    user_counts = np.bincount(users, minlength=n_users)
    item_counts = np.bincount(items, minlength=n_items)

    for _ in range(BIAS_ITERS):
        item_bias = np.bincount(
            items, weights=ratings - mu - user_bias[users], minlength=n_items
        )
        item_bias /= item_counts + LAMBDA_I
        user_bias = np.bincount(
            users, weights=ratings - mu - item_bias[items], minlength=n_users
        )
        user_bias /= user_counts + LAMBDA_U

    return user_bias.astype(np.float32), item_bias.astype(np.float32)


def residual_matrix(
    users: np.ndarray,
    items: np.ndarray,
    ratings: np.ndarray,
    user_bias: np.ndarray,
    item_bias: np.ndarray,
    mu: float,
    n_users: int,
    n_items: int,
) -> sparse.csr_matrix:
    values = (ratings - mu - user_bias[users] - item_bias[items]).astype(np.float32)
    return sparse.csr_matrix(
        (values, (users, items)), shape=(n_users, n_items), dtype=np.float32
    )


def randomized_svd(
    matrix: sparse.csr_matrix, k: int
) -> tuple[np.ndarray, np.ndarray]:
    """Randomised SVD. Returns U (users x k) and V (items x k, with S folded in)."""
    n_users, n_items = matrix.shape
    sketch = min(k + OVERSAMPLES, min(n_users, n_items))

    omega = rng.standard_normal((n_items, sketch)).astype(np.float32)
    y = matrix @ omega
    q, _ = np.linalg.qr(y)

    for _ in range(POWER_ITER):
        z = matrix.T @ q
        qz, _ = np.linalg.qr(z)
        y = matrix @ qz
        q, _ = np.linalg.qr(y)

    b = (matrix.T @ q).T  # sketch x items
    ub, singular, vt = np.linalg.svd(b, full_matrices=False)
    u = q @ ub[:, :k]
    v = vt[:k].T * singular[:k]

    # Stable signs: make each component's largest loading positive.
    if len(v):
        pivot = np.argmax(np.abs(v), axis=0)
        signs = np.sign(v[pivot, np.arange(k)])
        signs[signs == 0] = 1.0
        v *= signs
        u *= signs

    return u.astype(np.float32), v.astype(np.float32)


def build_genre_matrix(catalog: list[dict], n_genres: int) -> np.ndarray:
    matrix = np.zeros((len(catalog), n_genres), dtype=np.float32)
    for idx, movie in enumerate(catalog):
        if movie["g"]:
            matrix[idx, movie["g"]] = 1.0
    totals = matrix.sum(axis=1, keepdims=True)
    totals[totals == 0] = 1.0
    return matrix / totals


def genre_affinities(
    item_ids: np.ndarray,
    ratings: np.ndarray,
    user_mean: float,
    genre_matrix: np.ndarray,
    n_genres: int,
) -> np.ndarray:
    """Mean rating deviation of the viewer within each genre, shrunk to zero."""
    sums = np.zeros(n_genres, dtype=np.float64)
    counts = np.zeros(n_genres, dtype=np.float64)
    deviations = ratings - user_mean

    if len(item_ids):
        memberships = genre_matrix[item_ids] > 0
        for row, deviation in zip(memberships, deviations):
            sums[row] += deviation
            counts[row] += 1

    return (sums / (counts + GENRE_SHRINK)).astype(np.float32)


def fold_in(
    item_ids: np.ndarray,
    ratings: np.ndarray,
    v: np.ndarray,
    inv: np.ndarray,
    item_bias: np.ndarray,
    mu: float,
) -> tuple[float, np.ndarray, float]:
    count = len(ratings)
    user_mean = float(ratings.mean()) if count else mu
    raw = ratings - mu - item_bias[item_ids]
    user_bias = float(raw.sum() / (LAMBDA_U + count)) if count else 0.0
    residual = ratings - mu - user_bias - item_bias[item_ids]
    praw = v[item_ids].T @ residual
    profile = inv @ praw
    return user_bias, profile.astype(np.float32), user_mean


def metrics_from_ranks(ranks: np.ndarray) -> dict[str, float]:
    ranks = np.asarray(ranks)
    ndcg = np.where(ranks <= 10, 1.0 / np.log2(ranks + 1), 0.0)
    return {
        "ndcg10": round(float(ndcg.mean()), 4),
        "hr10": round(float((ranks <= 10).mean()), 4),
        "mrr10": round(float(np.where(ranks <= 10, 1.0 / ranks, 0.0).mean()), 4),
    }


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)

    log("loading processed data")
    split = np.load(PROCESSED / "splits.npz")
    catalog: list[dict] = json.loads((PROCESSED / "catalog.json").read_text())
    stats = json.loads((PROCESSED / "stats.json").read_text())
    genres: list[str] = stats["genres"]
    n_genres = len(genres)

    n_users = int(len(split["user_ids"]))
    n_items = int(len(split["item_ids"]))
    genre_matrix = build_genre_matrix(catalog, n_genres)
    popularity = np.array([movie["p"] for movie in catalog], dtype=np.float32)

    train_u = split["train_user"]
    train_i = split["train_item"]
    train_r = split["train_rating"]
    val_u = split["val_user"]
    val_i = split["val_item"]
    test_u = split["test_user"]
    test_i = split["test_item"]

    mu = float(train_r.mean())
    log(f"train: {len(train_r):,} ratings, mu={mu:.3f}, {n_users:,} users, {n_items:,} films")

    user_bias, item_bias = fit_biases(
        train_u, train_i, train_r, n_users, n_items, mu
    )
    matrix = residual_matrix(
        train_u, train_i, train_r, user_bias, item_bias, mu, n_users, n_items
    )
    log(f"residual matrix: {matrix.nnz:,} non-zeros")

    log("factorising (this is the slow part)")
    _, v = randomized_svd(matrix, DIM)
    log("factorisation done")

    gram = v.T @ v + np.eye(DIM, dtype=np.float32) * LAMBDA_P
    inv = np.linalg.inv(gram).astype(np.float32)

    user_train_counts = np.bincount(train_u, minlength=n_users)
    val_by_user: dict[int, tuple[int, float]] = {
        int(u): (int(i), float(r))
        for u, i, r in zip(val_u, val_i, split["val_rating"])
    }
    test_by_user: dict[int, tuple[int, float]] = {
        int(u): (int(i), float(r))
        for u, i, r in zip(test_u, test_i, split["test_rating"])
    }

    eligible = np.flatnonzero(user_train_counts >= MIN_TRAIN_FOR_EVAL)
    eligible = np.array([u for u in eligible if int(u) in val_by_user and int(u) in test_by_user])
    rng.shuffle(eligible)
    half = min(EVAL_USERS // 2, len(eligible) // 2)
    tune_users = eligible[:half]
    test_users = eligible[half : half * 2]
    log(f"evaluation users: {len(tune_users):,} tune / {len(test_users):,} test")

    # Per-user slices of the training interactions (rows are time ordered).
    train_order = np.argsort(train_u, kind="stable")
    train_u_sorted = train_u[train_order]
    train_i_sorted = train_i[train_order]
    train_r_sorted = train_r[train_order]
    train_counts = np.bincount(train_u_sorted, minlength=n_users)
    train_offsets = np.concatenate([[0], np.cumsum(train_counts)])

    def profile_slice(user: int, extra: tuple[int, float] | None = None):
        start, end = int(train_offsets[user]), int(train_offsets[user + 1])
        items = train_i_sorted[start:end]
        ratings = train_r_sorted[start:end]
        if extra is not None:
            items = np.append(items, extra[0])
            ratings = np.append(ratings, extra[1])
        return items, ratings

    # Evaluation ranks the positive against every unseen film, exactly as the
    # Worker does. Components use the same normalisation on both sides:
    # personal fit and genre affinity z-scored over eligible items, item bias
    # z-scored over the catalogue, popularity already standardised globally.
    item_bias_z = zscore(item_bias).astype(np.float32)

    def score_users(
        users: np.ndarray,
        mode: str,
        blends: list[tuple[float, float, float]],
    ) -> dict[tuple[float, float, float], np.ndarray]:
        ranks = {
            blend: np.empty(len(users), dtype=np.int32) for blend in blends
        }

        for start in range(0, len(users), EVAL_BATCH):
            batch = users[start : start + EVAL_BATCH]
            size = len(batch)
            components = np.empty((size, 4, n_items), dtype=np.float32)
            masks = np.empty((size, n_items), dtype=bool)
            positives = np.empty(size, dtype=np.int32)

            for row, raw_user in enumerate(batch):
                user = int(raw_user)
                if mode == "val":
                    positive, extra = val_by_user[user][0], None
                else:
                    positive, extra = test_by_user[user][0], val_by_user[user]
                items, ratings = profile_slice(user, extra)
                eligible = np.ones(n_items, dtype=bool)
                eligible[items] = False
                eligible[positive] = False

                _, profile, user_mean = fold_in(
                    items, ratings, v, inv, item_bias, mu
                )
                affinity = (v @ profile).astype(np.float32)
                affinities = genre_affinities(
                    items, ratings, user_mean, genre_matrix, n_genres
                )
                genre_item = (genre_matrix @ affinities).astype(np.float32)

                personal = (affinity - float(affinity[eligible].mean())) / (
                    float(affinity[eligible].std()) or 1.0
                )
                genre_norm = (
                    genre_item - float(genre_item[eligible].mean())
                ) / (float(genre_item[eligible].std()) or 1.0)

                components[row, 0] = personal.astype(np.float32)
                components[row, 1] = item_bias_z
                components[row, 2] = genre_norm.astype(np.float32)
                components[row, 3] = popularity
                masks[row] = eligible
                positives[row] = positive

            rows = np.arange(size)
            positive_scores = {
                blend: (
                    components[rows, 0, positives]
                    + blend[0] * components[rows, 1, positives]
                    + blend[1] * components[rows, 2, positives]
                    + blend[2] * components[rows, 3, positives]
                )
                for blend in blends
            }
            for blend in blends:
                wq, wg, wpop = blend
                score = (
                    components[:, 0]
                    + wq * components[:, 1]
                    + wg * components[:, 2]
                    + wpop * components[:, 3]
                )
                score[~masks] = -np.inf
                ranks[blend][start : start + size] = (
                    (score > positive_scores[blend][:, None]).sum(axis=1) + 1
                )

        return ranks

    def m(ranks: np.ndarray) -> dict:
        return metrics_from_ranks(ranks)

    def log_metrics(label: str, metrics: dict) -> None:
        log(
            f"{label}: NDCG@10={metrics['ndcg10']:.4f} "
            f"HR@10={metrics['hr10']:.4f} MRR@10={metrics['mrr10']:.4f}"
        )

    tune_sample = tune_users[: min(EVAL_TUNE_USERS, len(tune_users))]
    blends = [
        (wq, wg, wpop)
        for wq in GRID_QUALITY
        for wg in GRID_GENRE
        for wpop in GRID_POPULARITY
    ]
    for baseline in ((0.0, 0.0, 0.0), (0.0, 0.0, 1.0)):
        if baseline not in blends:
            blends.append(baseline)
    tune_ranks = score_users(tune_sample, "val", blends)
    best_blend, best_metrics = max(
        (
            (blend, m(ranks))
            for blend, ranks in tune_ranks.items()
            if blend != (0.0, 0.0, 0.0) and blend != (0.0, 0.0, 1.0)
        ),
        key=lambda pair: pair[1]["ndcg10"],
    )
    wq, wg, wpop = best_blend
    weights = {"quality": wq, "genre": wg, "popularity": wpop}

    log(
        f"best validation blend on {len(tune_sample):,} viewers: "
        f"quality={wq} genre={wg} popularity={wpop}"
    )
    log_metrics("  validation model", best_metrics)
    log_metrics("  validation CF-only", m(tune_ranks[(0.0, 0.0, 0.0)]))
    log_metrics("  validation popularity", m(tune_ranks[(0.0, 0.0, 1.0)]))

    test_ranks = score_users(
        test_users,
        "test",
        [best_blend, (0.0, 0.0, 0.0), (0.0, 0.0, 1.0)],
    )
    test_metrics = {
        "model": m(test_ranks[best_blend]),
        "cfOnly": m(test_ranks[(0.0, 0.0, 0.0)]),
        "popularity": m(test_ranks[(0.0, 0.0, 1.0)]),
    }
    log("test metrics (full catalogue):")
    log_metrics("  model", test_metrics["model"])
    log_metrics("  CF-only", test_metrics["cfOnly"])
    log_metrics("  popularity", test_metrics["popularity"])

    # Free the evaluation model before the final fit.
    del matrix, v, inv, gram, user_bias, item_bias
    gc.collect()

    log("refitting on all interactions for the deployed model")
    all_u = np.concatenate([train_u, val_u, test_u])
    all_i = np.concatenate([train_i, val_i, test_i])
    all_r = np.concatenate([train_r, split["val_rating"], split["test_rating"]])
    mu_all = float(all_r.mean())
    user_bias_all, item_bias_all = fit_biases(
        all_u, all_i, all_r, n_users, n_items, mu_all
    )
    matrix_all = residual_matrix(
        all_u, all_i, all_r, user_bias_all, item_bias_all, mu_all, n_users, n_items
    )
    _, v_all = randomized_svd(matrix_all, DIM)
    log("final factorisation done")

    # Quantise item factors to int8 with one scale per latent dimension.
    max_abs = np.abs(v_all).max(axis=0)
    scales = (max_abs / 127.0).astype(np.float32)
    scales[scales < 1e-8] = 1.0
    quantised = np.clip(np.rint(v_all / scales), -127, 127).astype(np.int8)
    dequantised = quantised.astype(np.float32) * scales

    inv_final = np.linalg.inv(
        dequantised.T @ dequantised + np.eye(DIM, dtype=np.float32) * LAMBDA_P
    ).astype(np.float32)

    model_path = OUT / "model.bin"
    with model_path.open("wb") as fh:
        fh.write(b"MTN1")
        fh.write(struct.pack("<HI", DIM, n_items))
        fh.write(scales.astype("<f4").tobytes())
        fh.write(inv_final.astype("<f4").tobytes())
        fh.write(item_bias_all.astype("<f4").tobytes())
        fh.write(quantised.tobytes(order="C"))

    (OUT / "catalog.json").write_text(
        (PROCESSED / "catalog.json").read_text()
    )

    meta = {
        "built": time.strftime("%Y-%m-%d"),
        "dataset": {
            "name": "MovieLens 25M",
            "ratings": stats["ratings"],
            "users": stats["users"],
            "films": stats["films"],
            "sparsity": stats["sparsity"],
            "source": "https://grouplens.org/datasets/movielens/25m/",
        },
        "model": {
            "kind": "biased matrix factorisation",
            "factors": DIM,
            "lambdaP": LAMBDA_P,
            "lambdaU": LAMBDA_U,
            "lambdaI": LAMBDA_I,
            "mu": round(mu_all, 6),
            "weights": weights,
            "quantisation": "int8, symmetric, per-dimension scale",
        },
        "evaluation": {
            "protocol": {
                "split": "last rating per viewer held out, second-last for validation",
                "candidates": "full catalogue minus each viewer's rated films",
                "users": int(len(tune_users) + len(test_users)),
                "testUsers": int(len(test_users)),
            },
            "test": test_metrics,
        },
        "genres": genres,
        "artifacts": {
            "model": "model.bin",
            "catalog": "catalog.json",
        },
    }
    (OUT / "meta.json").write_text(json.dumps(meta, indent=2))

    size_mb = model_path.stat().st_size / 1024 / 1024
    log(f"wrote {model_path} ({size_mb:.2f} MB)")
    log(f"weights: {weights}")
    log(f"test metrics: {json.dumps(test_metrics)}")

    # A human sanity check: do the recommendations make sense?
    by_title = {movie["t"].lower(): idx for idx, movie in enumerate(catalog)}
    sample_titles = [
        "The Matrix",
        "Heat",
        "Pulp Fiction",
        "Spirited Away",
        "Mad Max: Fury Road",
    ]
    sample_idx = [by_title[t.lower()] for t in sample_titles if t.lower() in by_title]
    if sample_idx:
        items = np.array(sample_idx, dtype=np.int32)
        ratings = np.full(len(items), 5.0, dtype=np.float32)
        user_bias_u, profile, _ = fold_in(
            items, ratings, dequantised, inv_final, item_bias_all, mu_all
        )
        affinity_all = dequantised @ profile
        predicted_all = np.clip(
            mu_all + user_bias_u + item_bias_all + affinity_all, 0.5, 5.0
        )
        scores = (
            affinity_all
            + weights["quality"] * zscore(item_bias_all)
            + weights["genre"] * zscore(genre_matrix @ genre_affinities(
                items, ratings, float(ratings.mean()), genre_matrix, n_genres
            ))
            + weights["popularity"] * popularity
        )
        scores[sample_idx] = -np.inf
        top = np.argsort(scores)[::-1][:10]
        log("sanity check for a viewer who loves: " + ", ".join(sample_titles))
        for idx in top:
            log(
                f"  {catalog[idx]['t']} ({catalog[idx]['y']}) "
                f"predicted {predicted_all[idx]:.1f}"
            )


if __name__ == "__main__":
    main()
