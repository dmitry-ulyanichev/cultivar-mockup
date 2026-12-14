import { cacheLife, cacheTag } from 'next/cache';
import { getStrainByLegacyId, type CatalogStrain } from './catalog';
import { query } from './db';

export interface StrainTrait {
  traitKey: string;
  weight: number;
}

/**
 * Cached catalog reads for rendering.
 *
 * The catalog changes only when it is re-seeded or edited, so strain pages and
 * their metadata are cached rather than streamed on every request. Tagging
 * with `catalog` allows on-demand invalidation after an edit.
 *
 * Keep `use cache` out of lib/catalog.ts: that module is also imported by CLI
 * scripts and route handlers where the directive has no meaning.
 */

export async function getCachedStrain(
  legacyId: string
): Promise<CatalogStrain | null> {
  'use cache';
  cacheLife('hours');
  cacheTag('catalog', `strain:${legacyId}`);
  return getStrainByLegacyId(legacyId);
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
