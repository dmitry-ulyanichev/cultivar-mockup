import 'server-only';
import { query } from '@/lib/db';
import { rankMatches, type Criterion, type StrainProfile } from './scoring';

interface TraitRow {
  strain_id: string;
  trait_key: string;
  weight: string;
}

interface StrainRow {
  id: string;
  seed_type: string | null;
  sativa_ratio: number | null;
  odor_level: string | null;
  ease_easy: string | null;
  ease_hard: string | null;
  duration_weeks: string | null;
  height_cm: string | null;
  yield_indoor_g_m2: string | null;
  yield_outdoor_g_plant: string | null;
}

const num = (value: string | null) => (value === null ? null : Number(value));

/**
 * Loads the whole catalog into memory and scores it.
 *
 * Correct and simple at this size (tens of strains). When the catalog grows
 * into the thousands, push the scalar filters (odor, duration, height, yield)
 * into SQL first and only score the surviving rows.
 */
async function loadProfiles(): Promise<StrainProfile[]> {
  const [strains, traits] = await Promise.all([
    query<StrainRow>(
      `select id, seed_type, sativa_ratio, odor_level, ease_easy, ease_hard,
              duration_weeks, height_cm, yield_indoor_g_m2, yield_outdoor_g_plant
         from strains`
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

export async function runFinder(
  criteria: Criterion[],
  referenceStrainId?: string | null
) {
  if (criteria.length === 0 && !referenceStrainId) return [];
  const profiles = await loadProfiles();
  const reference = referenceStrainId
    ? profiles.find((profile) => profile.id === referenceStrainId)
    : undefined;
  return rankMatches(profiles, criteria, reference);
}
