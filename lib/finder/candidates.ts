import 'server-only';
import { query } from '@/lib/db';
import type { StrainProfile } from './scoring';

interface TraitRow {
  strain_id: string;
  trait_key: string;
  weight: string;
}

interface StrainRow {
  id: string;
  legacy_id: string | null;
  name: string;
  breeder: string;
  seed_type: string | null;
  sativa_ratio: number | null;
  odor_level: string | null;
  ease_easy: string | null;
  ease_hard: string | null;
  duration_weeks: string | null;
  height_cm: string | null;
  yield_indoor_g_m2: string | null;
  yield_outdoor_g_plant: string | null;
  rating: string | null;
  popularity_views: number;
}

const num = (value: string | null) => (value === null ? null : Number(value));

/**
 * A strain as the finder needs it: the scoring profile plus the few display
 * fields the results list shows.
 */
export interface FinderCandidate extends StrainProfile {
  legacyId: string;
  name: string;
  breeder: string;
  rating: number | null;
  popularityViews: number;
}

/**
 * Loads the whole catalog for the finder.
 *
 * At 46 strains the entire dataset is a few kilobytes, so it is shipped to the
 * client and ranked there. That is what makes the mockup's instant re-ranking
 * possible without a round trip per pill.
 *
 * When the catalog grows into the thousands this must change: push the scalar
 * filters into SQL, page the candidates, and move ranking back to the server.
 * The scoring functions themselves stay pure either way.
 */
export async function getFinderCandidates(): Promise<FinderCandidate[]> {
  const [strains, traits] = await Promise.all([
    query<StrainRow>(
      `select s.id, s.legacy_id, s.name, b.name as breeder, s.seed_type,
              s.sativa_ratio, s.odor_level, s.ease_easy, s.ease_hard,
              s.duration_weeks, s.height_cm, s.yield_indoor_g_m2,
              s.yield_outdoor_g_plant, s.rating, s.popularity_views
         from strains s
         join breeders b on b.id = s.breeder_id
        where s.legacy_id is not null`
    ),
    query<TraitRow>('select strain_id, trait_key, weight from strain_traits'),
  ]);

  const byStrain = new Map<string, Record<string, number>>();
  for (const row of traits) {
    const existing = byStrain.get(row.strain_id) ?? {};
    existing[row.trait_key] = Number(row.weight);
    byStrain.set(row.strain_id, existing);
  }

  return strains.map((row) => ({
    id: row.id,
    legacyId: row.legacy_id ?? row.id,
    name: row.name,
    breeder: row.breeder,
    rating: row.rating === null ? null : Number(row.rating),
    popularityViews: row.popularity_views,
    seedType: row.seed_type,
    sativaRatio: row.sativa_ratio,
    odorLevel: row.odor_level,
    easeEasy: num(row.ease_easy),
    easeHard: num(row.ease_hard),
    durationWeeks: num(row.duration_weeks),
    heightCm: num(row.height_cm),
    yieldIndoorGm2: num(row.yield_indoor_g_m2),
    yieldOutdoorGPlant: num(row.yield_outdoor_g_plant),
    traits: byStrain.get(row.id) ?? {},
  }));
}

/** Lookup by id for the reference picker, which must not send the whole catalog. */
export async function searchStrains(
  term: string,
  limit = 8
): Promise<
  { id: string; legacyId: string; name: string; breeder: string }[]
> {
  const rows = await query<{
    id: string;
    legacy_id: string | null;
    name: string;
    breeder: string;
  }>(
    `select s.id, s.legacy_id, s.name, b.name as breeder
       from strains s
       join breeders b on b.id = s.breeder_id
      where s.legacy_id is not null
        and ($1 = '' or s.name ilike '%' || $1 || '%' or b.name ilike '%' || $1 || '%')
      order by s.popularity_views desc
      limit $2`,
    [term, limit]
  );

  return rows.map((row) => ({
    id: row.id,
    legacyId: row.legacy_id ?? row.id,
    name: row.name,
    breeder: row.breeder,
  }));
}
