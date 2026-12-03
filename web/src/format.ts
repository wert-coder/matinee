export function compactNumber(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

export function fullNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

export function yearLabel(year: number | null): string {
  return year ? String(year) : "n.d.";
}

export function genreLine(genres: string[], limit = 2): string {
  if (!genres.length) return "Unclassified";
  return genres.slice(0, limit).join(" / ");
}

export function decadeLabel(decade: number): string {
  return `${decade}s`;
}

export function plural(value: number, singular: string, pluralForm = `${singular}s`): string {
  return value === 1 ? singular : pluralForm;
}
