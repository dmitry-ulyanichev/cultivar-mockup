import type { Route } from 'next';

/** Canonical public URL for a strain: /strain/<breeder-slug>/<strain-slug>. */
export function strainPath(breederSlug: string, strainSlug: string): Route {
  return `/strain/${encodeURIComponent(breederSlug)}/${encodeURIComponent(strainSlug)}` as Route;
}
