import { useCatalogue } from "../catalogue";
import { compact } from "../format";
import { CheckIcon, FilmIcon, GlobeIcon, HeartIcon, InfoIcon, XIcon } from "../icons";
import { Link } from "../router";

export function HowItWorks() {
  const { catalogue } = useCatalogue();

  return (
    <div className="page page--how">
      <div className="container how">
        <header className="how-hero">
          <p className="eyebrow">How it works</p>
          <h1>A recommender, not a mystery box.</h1>
          <p>
            Matinee is a small, legible recommendation engine. It knows what you love, what each
            film is made of, and how those two things line up. That&apos;s it.
          </p>
        </header>

        <section className="how-steps">
          <div className="how-step">
            <span className="how-step__number">01</span>
            <div>
              <h2>You leave a trail.</h2>
              <p>
                A heart means “more like this.” An <XIcon size={13} /> means “less like this.” A
                bookmark is just for you. Three hearts are enough to find a direction; every tap
                after that sharpens the edges.
              </p>
            </div>
          </div>
          <div className="how-step">
            <span className="how-step__number">02</span>
            <div>
              <h2>Each film becomes a set of signals.</h2>
              <p>
                Genres, keywords, director, cast, decade, and language. Rare details carry more
                weight than generic ones, so “slow-burn neo-noir” matters more than “drama.” The
                result is a taste vector: a fingerprint made of the films you love, minus the ones
                you don&apos;t.
              </p>
            </div>
          </div>
          <div className="how-step">
            <span className="how-step__number">03</span>
            <div>
              <h2>Every film gets a match.</h2>
              <p>
                Matinee compares your fingerprint with every film in the catalogue. It blends that
                fit with a light quality prior and a freshness nudge, then removes near-duplicates
                so the feed doesn&apos;t become six versions of the same film.
              </p>
            </div>
          </div>
          <div className="how-step">
            <span className="how-step__number">04</span>
            <div>
              <h2>You see the reason.</h2>
              <p>
                “Because you loved <em>Parasite</em>” is not decoration. It comes from the strongest
                shared signal between that film and the one being recommended — a director, a
                cluster of keywords, a genre, an era.
              </p>
            </div>
          </div>
        </section>

        <section className="how-grid">
          <div className="how-card">
            <div className="how-card__icon">
              <HeartIcon size={20} />
            </div>
            <h2>What shapes your taste</h2>
            <ul>
              <li>Films you love</li>
              <li>Films you pass on</li>
              <li>Nothing else</li>
            </ul>
            <p>No demographics, no “people like you,” no engagement history.</p>
          </div>
          <div className="how-card">
            <div className="how-card__icon">
              <FilmIcon size={20} />
            </div>
            <h2>What Matinee knows about a film</h2>
            <ul>
              <li>Genres and keywords</li>
              <li>Director and principal cast</li>
              <li>Era, language, and runtime</li>
              <li>Rating strength and popularity</li>
            </ul>
            <p>All from TMDB, refreshed when the catalogue is rebuilt.</p>
          </div>
          <div className="how-card">
            <div className="how-card__icon">
              <GlobeIcon size={20} />
            </div>
            <h2>Where it can fall short</h2>
            <ul>
              <li>A finite, English-language-leaning catalogue</li>
              <li>Keywords can be noisy</li>
              <li>Streaming rights vary by region</li>
              <li>Three films are a direction, not a verdict</li>
            </ul>
            <p>More ratings and more variety in what you love both help.</p>
          </div>
        </section>

        <section className="how-note">
          <div className="how-note__icon">
            <InfoIcon size={20} />
          </div>
          <div>
            <h2>What this isn&apos;t</h2>
            <p>
              It isn&apos;t a chatbot, a quiz, or a feed designed to keep you scrolling. There is no
              prompt box and no invisible “AI” deciding what you should feel. It&apos;s a ranking
              system with a visible reason behind each pick.
            </p>
          </div>
        </section>

        <section className="how-data">
          <div>
            <p className="eyebrow">The catalogue</p>
            <h2>{catalogue ? `${compact(catalogue.count)} films, one shelf.` : "A living catalogue."}</h2>
            <p>
              Film data and posters come from TMDB. Streaming availability is provided by JustWatch
              through TMDB and is shown for your selected region. Matinee is not endorsed or
              certified by TMDB.
            </p>
          </div>
          <div className="how-data__links">
            <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer" className="btn btn--secondary">
              TMDB
            </a>
            <a href="https://www.justwatch.com/" target="_blank" rel="noreferrer" className="btn btn--secondary">
              JustWatch
            </a>
            <a href="https://github.com/wert-coder/matinee" target="_blank" rel="noreferrer" className="btn btn--secondary">
              Source on GitHub
            </a>
          </div>
        </section>

        <section className="how-cta">
          <div>
            <p className="eyebrow">Enough theory</p>
            <h2>Pick three films you love.</h2>
            <p>The feed will explain itself.</p>
          </div>
          <Link to="/" className="btn btn--primary">
            Start with three
          </Link>
        </section>

        <p className="how-fine">
          <CheckIcon size={14} /> Guest ratings live in this browser. Account ratings are stored in
          Cloudflare D1 so they can sync. No analytics or advertising trackers are loaded.
        </p>
      </div>
    </div>
  );
}
