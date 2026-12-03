# Matinee

A private film desk. Rate a handful of films you love; Matinee folds those
ratings into a 128-dimensional taste profile and ranks the MovieLens catalogue
against it.

No accounts, no analytics, no chat box. Ratings and the watchlist live in the
browser; the recommendation endpoint is stateless.

- **ML:** biased matrix factorisation over 25M MovieLens ratings, with a
  fold-in ridge regression for new viewers and a small learned ranking blend.
- **Serving:** one Cloudflare Worker + Workers Assets. The model is quantised
  to int8 and loaded once per isolate.
- **UI:** React, TypeScript, hand-written CSS, self-hosted type. Poster plates
  are generated deterministically from film metadata.

> **Live:** [matinee.wert-coder.workers.dev](https://matinee.wert-coder.workers.dev)

## How it works

1. `ml/prepare.py` filters MovieLens 25M to films with ≥100 ratings and viewers
   with ≥10 ratings, cleans titles, picks genome tags, and makes a time-based
   per-viewer split (last rating = test, second-last = validation).
2. `ml/train.py` fits regularised user/item biases, factorises the residual
   matrix with a randomised SVD (128 factors), tunes the ranking blend on the
   validation split, evaluates on a disjoint group of test viewers, then
   refits on all interactions.
3. The item factors are quantised to int8 and exported with a per-dimension
   scale, the ridge inverse, item biases, a compact catalogue, and metadata.
4. The Worker parses those artifacts, folds in the viewer's ratings at request
   time, and scores the catalogue. Nothing is stored server-side.

Evaluation protocol: one held-out positive per viewer ranked against every
unseen film in the catalogue (10,326 candidates), exactly as serving does.
The validation split chose the blend weights on 1,000 viewers; the test users
were a disjoint group of 2,000.

| Ranker | NDCG@10 | Hit@10 | MRR@10 |
| --- | ---: | ---: | ---: |
| Matinee blend | **0.0247** | **4.65%** | **0.0181** |
| Collaborative only | 0.0235 | 4.35% | 0.0174 |
| Popularity baseline | 0.0236 | 4.45% | 0.0172 |

Leave-one-out ranking over a frozen 2019 catalogue is a proxy, not a promise:
consensus films are easier to hit than a real evening's choice. Still, the
blend beats both baselines on the disjoint test group, and its weights came
from validation alone.

![Discover](docs/02-discover.png)
## Stack

| Layer | Choice |
| --- | --- |
| Model | NumPy / SciPy randomised SVD, explicit-feedback matrix factorisation |
| API | Cloudflare Worker, TypeScript, Workers Assets |
| Web | React 19, Vite, TypeScript, hand-written CSS |
| Type | Instrument Serif, Inter, IBM Plex Mono via Fontsource |
| Data | [MovieLens 25M](https://grouplens.org/datasets/movielens/25m/) |

## Local development

Requirements: Node 24+, Python 3.12+, `make`, and about 2 GB of free disk for
the dataset and processed splits.

```bash
npm install
python3 -m venv .venv
.venv/bin/pip install -r ml/requirements.txt

# 1. Download ~262 MB of MovieLens data (parallel, resumable)
./scripts/fetch-data.sh

# 2. Build catalog/splits, then train and export the model
make -C ml prepare
make -C ml train

# 3. Run the Worker API and Vite together
npm run dev
```

The app is at `http://localhost:5173`; the API proxies to
`http://127.0.0.1:8787`.

`scripts/mock-model.py` writes a tiny synthetic model if you only want to work
on the interface without downloading the dataset. It is overwritten by a real
training run.

### Useful commands

```bash
npm run check   # typecheck web + worker
npm run build   # typecheck and production build to dist/
npm run deploy  # build and deploy with Wrangler
```

## Deploying

The Worker and static assets deploy together. The live instance is at
[matinee.wert-coder.workers.dev](https://matinee.wert-coder.workers.dev).

```bash
npx wrangler login
npx wrangler deploy -c worker/wrangler.jsonc
```

The model artifacts are committed under `web/public/model/`, so a fresh clone
can deploy without retraining. For automatic deployment from GitHub, add
`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as repository secrets. The
deploy workflow skips gracefully when they are absent.

## Data and licence

Code is MIT licensed. The ratings, film metadata and genome tags come from
GroupLens Research's MovieLens 25M dataset and remain subject to its
non-commercial usage terms. The trained factor artifacts are included only to
make this demonstration deployable. Matinee is not affiliated with GroupLens,
MovieLens or any streaming service.

Poster art is intentionally absent: each film gets a generated typographic
plate, so the catalogue never depends on an image CDN and never breaks on a
missing poster.
