export function Skeleton({ className = "" }: { className?: string }) {
  return <span className={`skeleton ${className}`} aria-hidden="true" />;
}

export function RowSkeleton({ cards = 6 }: { cards?: number }) {
  return (
    <div className="row-skeleton" aria-hidden="true">
      {Array.from({ length: cards }, (_, index) => (
        <div className="row-skeleton__item" key={index}>
          <Skeleton className="skeleton--poster" />
          <Skeleton className="skeleton--line" />
          <Skeleton className="skeleton--line skeleton--short" />
        </div>
      ))}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="page-skeleton" aria-hidden="true">
      <Skeleton className="skeleton--hero" />
      <RowSkeleton />
      <RowSkeleton />
    </div>
  );
}
