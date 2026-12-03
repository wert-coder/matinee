import { useMeta } from "../hooks";
import { compactNumber, fullNumber } from "../format";
import { ExternalIcon } from "../icons";
import { Link } from "../router";

const METRIC_LABELS: Record<string, string> = {
  model: "Matinee blend",
  cfOnly: "Collaborative only",
  popularity: "Popularity baseline",
};

export function Method() {
  const meta = useMeta();

  return (
    <article className="method">
      <header className="method__head">
        <p className="eyebrow">Method</p>
        <h1 className="display page-title">
          A recommender, <em>not an oracle.</em>
        </h1>
        <p className="lede">
          Matinee is a biased matrix-factorisation model with a small ranking
          layer. The copy is editorial; the ranking is arithmetic. Here is the
          whole machine.
        </p>
      </header>

      <section className="method__section">
        <span className="method__number">01</span>
        <div>
          <h2>The data</h2>
          <p>
            {meta ? (
              <>
                {fullNumber(meta.dataset.ratings)} ratings from{" "}
                {fullNumber(meta.dataset.users)} viewers across{" "}
                {fullNumber(meta.dataset.films)} films, taken from the public{" "}
                <a
                  href="https://grouplens.org/datasets/movielens/25m/"
                  target="_blank"
                  rel="noreferrer"
                >
                  MovieLens 25M
                </a>{" "}
                release. The version on the desk is trimmed to films with at
                least 100 ratings and viewers with at least 10, so the factors
                are not built on one-off noise. The catalogue ends in 2019;
                there is no live streaming inventory.
              </>
            ) : (
              "Loading the dataset card…"
            )}
          </p>
        </div>
      </section>

      <section className="method__section">
        <span className="method__number">02</span>
        <div>
          <h2>The model</h2>
          <p>
            Every rating is stripped of a global mean and regularised user and
            item biases. The residual matrix is factorised with a randomised
            SVD into {meta?.model.factors ?? 128} latent dimensions. Similar
            films are close in that space; a viewer is a weighted combination of
            the films they rated.
          </p>
          <p>
            A new viewer is folded in at request time, not retrained per visit.
            The 128-dimensional taste vector solves a ridge regression against
            the item factors:
          </p>
          <pre className="formula">
            p<sub>u</sub> = (Q<sup>T</sup>Q + λI)<sup>−1</sup> Q<sup>T</sup>r<sub>u</sub>
          </pre>
          <p>
            The stored factors are quantised to signed 8-bit integers with one
            scale per dimension, which keeps the shipped model under a few
            megabytes and makes the edge worker cheap to run.
          </p>
        </div>
      </section>

      <section className="method__section">
        <span className="method__number">03</span>
        <div>
          <h2>The ranking</h2>
          <p>
            Personal fit alone over-rewards obscurity. The final score combines
            four signals, weighted on a validation split. Two survived: personal
            fit at 1.0 and genre affinity at 0.4. Quality and popularity were
            tested and set to zero.
          </p>
          <ul className="method__list">
            <li>
              <strong>Personal fit</strong> — the dot product of your folded-in
              taste vector and a film’s factors.
            </li>
            <li>
              <strong>Quality</strong> — the film’s regularised item bias, not
              its raw average rating. Validated at zero: weighting consensus
              quality pushed the list back toward famous films.
            </li>
            <li>
              <strong>Genre affinity</strong> — how far above your own mean you
              rate each genre, shrunk toward zero for thin evidence.
            </li>
            <li>
              <strong>Popularity</strong> — a log-scaled rating count, kept as a
              prior against catalogue noise. Validated at zero too.
            </li>
          </ul>
          {meta ? (
            <p className="mono-note">
              Weights · quality {meta.model.weights.quality.toFixed(2)} · genre{" "}
              {meta.model.weights.genre.toFixed(2)} · popularity{" "}
              {meta.model.weights.popularity.toFixed(2)}
            </p>
          ) : null}
        </div>
      </section>

      <section className="method__section">
        <span className="method__number">04</span>
        <div>
          <h2>The evidence</h2>
          <p>
            Evaluation holds out each viewer’s most recent rating, folds the
            model in from everything older, and ranks the held-out title against
            the entire unseen catalogue — roughly {meta ? fullNumber(meta.dataset.films) : "10,000"}{" "}
            films, not a short negative sample. The validation split picked the
            blending weights; the numbers below are from a disjoint test group
            of {meta ? fullNumber(meta.evaluation.protocol.testUsers) : "—"}{" "}
            viewers.
          </p>
          {meta ? (
            <div className="metrics">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Ranker</th>
                    <th scope="col">NDCG@10</th>
                    <th scope="col">Hit@10</th>
                    <th scope="col">MRR@10</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(meta.evaluation.test).map(([key, metrics]) => (
                    <tr key={key} className={key === "model" ? "is-model" : ""}>
                      <th scope="row">{METRIC_LABELS[key] ?? key}</th>
                      <td>{metrics.ndcg10.toFixed(3)}</td>
                      <td>{metrics.hr10.toFixed(3)}</td>
                      <td>{metrics.mrr10.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <p className="method__caveat">
            This is a useful desktop recommender, not a production streaming
            system. The catalogue is frozen at 2019; leave-one-out evaluation
            rewards consensus films more than a real evening does; and a viewer
            with five ratings gives the model very little to go on. The code and
            the numbers are in the repository.
          </p>
        </div>
      </section>

      <section className="method__section">
        <span className="method__number">05</span>
        <div>
          <h2>Privacy, plainly</h2>
          <p>
            There are no accounts, cookies for tracking, analytics scripts, or
            server-side profiles. Ratings and the watchlist are kept in this
            browser’s local storage. When you ask for a shortlist, the rating
            list is sent to a stateless Cloudflare Worker so it can score the
            request; nothing is written to a database. Export or delete
            everything from the{" "}
            <Link to="/taste">taste page</Link>.
          </p>
        </div>
      </section>

      <section className="method__section">
        <span className="method__number">06</span>
        <div>
          <h2>The credit</h2>
          <p>
            Film metadata and ratings come from GroupLens Research’s MovieLens
            25M dataset, used here as a non-commercial demonstration. Poster art
            is deliberately absent: instead, every film gets a generated
            typographic plate, so the catalogue never breaks on a missing image
            and never pays an image CDN to exist.
          </p>
          {meta ? (
            <p className="mono-note">
              Trained {meta.built} · {compactNumber(meta.dataset.ratings)} ratings ·{" "}
              {meta.model.quantisation}
            </p>
          ) : null}
          <p className="method__links">
            <a href="https://grouplens.org/datasets/movielens/25m/" target="_blank" rel="noreferrer">
              MovieLens <ExternalIcon />
            </a>
            <a href="https://github.com/wert-coder/matinee" target="_blank" rel="noreferrer">
              Source <ExternalIcon />
            </a>
            <Link to="/taste">Your profile</Link>
          </p>
        </div>
      </section>
    </article>
  );
}
