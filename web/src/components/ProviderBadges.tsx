import { image, providerWatchUrl, regionName } from "../format";
import { ExternalIcon } from "../icons";
import type { Film, Provider } from "../types";
import { REGIONS } from "../store";

interface Props {
  film: Film;
  providers: Record<number, Provider>;
  region: string;
  onRegionChange: (region: string) => void;
}

function ProviderLogo({ provider, name }: { provider?: Provider; name: string }) {
  const src = image(provider?.l ?? null, "w92");
  return (
    <span className="provider" title={name}>
      {src ? <img src={src} alt="" loading="lazy" /> : <span className="provider__fallback">{name.slice(0, 1)}</span>}
      <span className="provider__name">{name}</span>
    </span>
  );
}

export function ProviderBadges({ film, providers, region, onRegionChange }: Props) {
  const watch = film.watch[region];
  const streaming = (watch?.f ?? []).map((id) => ({ id, name: providers[id]?.n ?? `Provider ${id}`, provider: providers[id] }));
  const rent = (watch?.r ?? []).map((id) => providers[id]?.n ?? `Provider ${id}`);
  const buy = (watch?.b ?? []).map((id) => providers[id]?.n ?? `Provider ${id}`);

  return (
    <section className="watch-card">
      <div className="watch-card__head">
        <div>
          <p className="eyebrow">Where to watch</p>
          <h2>{regionName(region)}</h2>
        </div>
        <label className="region-select">
          <span className="sr-only">Streaming region</span>
          <select value={region} onChange={(event) => onRegionChange(event.target.value)}>
            {REGIONS.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </label>
      </div>

      {streaming.length ? (
        <div className="provider-grid">
          {streaming.map((item) => (
            <ProviderLogo key={item.id} provider={item.provider} name={item.name} />
          ))}
        </div>
      ) : (
        <p className="watch-card__empty">
          Not on a subscription service in {regionName(region)} right now.
        </p>
      )}

      {rent.length ? (
        <p className="watch-card__line">
          <span>Rent</span> {rent.join(" · ")}
        </p>
      ) : null}
      {buy.length ? (
        <p className="watch-card__line">
          <span>Buy</span> {buy.join(" · ")}
        </p>
      ) : null}

      <a className="watch-card__link" href={providerWatchUrl(film.id, region)} target="_blank" rel="noreferrer">
        All options on TMDB <ExternalIcon size={14} />
      </a>
      <p className="watch-card__fine">Streaming data by JustWatch.</p>
    </section>
  );
}
