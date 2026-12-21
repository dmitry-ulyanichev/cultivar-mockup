import type { Route } from 'next';

/** Canonical public URL for a strain: /strain/<breeder-slug>/<strain-slug>. */
export function strainPath(breederSlug: string, strainSlug: string): Route {
  return `/strain/${encodeURIComponent(breederSlug)}/${encodeURIComponent(strainSlug)}` as Route;
}

export type ReviewFocus = 'rating' | 'media' | 'data';

/** Dedicated leave-a-review page for one strain. */
export function strainReviewPath(
  breederSlug: string,
  strainSlug: string,
  focus?: ReviewFocus
): Route {
  const base = `${strainPath(breederSlug, strainSlug)}/review`;
  return (focus ? `${base}?focus=${focus}` : base) as Route;
}
