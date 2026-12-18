import { cacheLife, cacheTag } from 'next/cache';
import { getStrainBySlugs, type CatalogStrain } from './catalog';
import { query } from './db';
import {
  getSimilarCatalogStrains,
  type SimilarStrain,
} from './strain-similar';

export interface StrainTrait {
  traitKey: string;
  weight: number;
}

/**
 * Cached catalog reads for rendering.
 *
 * Keep `use cache` out of lib/catalog.ts: that module is also imported by CLI
 * scripts and route handlers where the directive has no meaning.
 */

export async function getCachedStrain(
  breederSlug: string,
  strainSlug: string
): Promise<CatalogStrain | null> {
  'use cache';
  cacheLife('hours');
  cacheTag('catalog', `strain:${breederSlug}/${strainSlug}`);
  return getStrainBySlugs(breederSlug, strainSlug);
}

export async function getCachedStrainTraits(
  strainId: string,
  limit = 16
): Promise<StrainTrait[]> {
  'use cache';
  cacheLife('hours');
  cacheTag('catalog', `strain:${strainId}`);

  const rows = await query<{ trait_key: string; weight: string }>(
    `select trait_key, weight
       from strain_traits
      where strain_id = $1
      order by weight desc
      limit $2`,
    [strainId, limit]
  );

  return rows.map((row) => ({
    traitKey: row.trait_key,
    weight: Number(row.weight),
  }));
}

export async function getCachedSimilarStrains(
  strainId: string,
  limit = 5
): Promise<SimilarStrain[]> {
  'use cache';
  cacheLife('hours');
  cacheTag('catalog', `strain:${strainId}`);
  return getSimilarCatalogStrains(strainId, limit);
}
