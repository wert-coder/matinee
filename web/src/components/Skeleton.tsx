export function PosterSkeleton() {
  return (
    <div className="card card--skeleton" aria-hidden="true">
      <div className="poster skeleton-block" />
      <div className="card__tools">
        <span className="skeleton-line skeleton-line--short" />
        <span className="skeleton-line skeleton-line--tiny" />
      </div>
    </div>
  );
}

export function GridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid" aria-busy="true" aria-label="Loading films">
      {Array.from({ length: count }, (_, index) => (
        <PosterSkeleton key={index} />
      ))}
    </div>
  );
}

export function LoadingBlock({ lines = 3 }: { lines?: number }) {
  return (
    <div className="loading-block" aria-busy="true" aria-label="Loading">
      {Array.from({ length: lines }, (_, index) => (
        <span
          key={index}
          className="skeleton-line"
          style={{ width: `${index === lines - 1 ? 62 : 100}%` }}
        />
      ))}
    </div>
  );
}
