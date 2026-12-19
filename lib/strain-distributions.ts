import 'server-only';
import { query } from '@/lib/db';
import type { StrainDistributions } from '@/lib/finder/types';

/**
 * Approved grower measurements behind the ridge charts.
 *
 * Catalog rows keep one summary value per trait for scoring, which makes a
 * synthesized ridge look like a single smooth bell. Individual measurements
 * carry the actual clusters and small local peaks: approved user opinions come
 * from `strain_opinions`, source-harvest measurements come from the compact
 * arrays in `strain_source_stats` (the importer no longer stores harvest rows
 * as opinions).
 */

interface DistributionRow {
  strain_id: string;
  seed_type: string | null;
  environment: string | null;
  sativa_perceived_pct: number | null;
  cycle_days: number | null;
  flower_days: number | null;
  mature_height_cm: string | null;
  yield_g_per_plant: string | null;
}

interface SourceDistributionRow {
  strain_id: string;
  sativa_values: Array<string | number> | null;
  duration_values: Array<string | number> | null;
  height_values: Array<string | number> | null;
  yield_indoor_plant_values: Array<string | number> | null;
}

type NumericInput = string | number | null | undefined;

const emptyDistributions = (): StrainDistributions => ({
  sativaPercent: [],
  durationWeeks: [],
  yieldGPlant: [],
  heightCm: [],
});

const finiteNumber = (value: NumericInput): number | null => {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

function distributionsFor(
  byStrain: Map<string, StrainDistributions>,
  strainId: string
): StrainDistributions {
  let distributions = byStrain.get(strainId);
  if (!distributions) {
    distributions = emptyDistributions();
    byStrain.set(strainId, distributions);
  }
  return distributions;
}

function groupRows(rows: DistributionRow[]): Map<string, StrainDistributions> {
  const byStrain = new Map<string, StrainDistributions>();

  for (const row of rows) {
    const distributions = distributionsFor(byStrain, row.strain_id);

    if (row.sativa_perceived_pct !== null) {
      const sativa = finiteNumber(row.sativa_perceived_pct);
      if (sativa !== null && sativa >= 0 && sativa <= 100) {
        distributions.sativaPercent.push(sativa);
      }
    }

    // Only the clock that belongs to this strain's seed type: autoflower weeks
    // are seed-to-harvest, photoperiod weeks are flowering only.
    const durationDays =
      row.seed_type === 'Autoflower'
        ? row.cycle_days
        : row.seed_type === 'Photoperiod'
          ? row.flower_days
          : null;
    if (durationDays !== null && durationDays > 0) {
      distributions.durationWeeks.push(Number((durationDays / 7).toFixed(1)));
    }

    // The profile's Indoor Plant Height chart excludes outdoor grows: outdoor
    // plants can be much taller for reasons the indoor comparison should not
    // inherit. Greenhouse and unspecified rows remain eligible.
    const height = finiteNumber(row.mature_height_cm);
    if (row.environment !== 'outdoor' && height !== null && height > 0) {
      distributions.heightCm.push(height);
    }

    // The yield chart is labelled for indoors grows, so exclude outdoor
    // harvests from its samples (and from the chart median derived by callers).
    const yieldGrams = finiteNumber(row.yield_g_per_plant);
    if (row.environment === 'indoor' && yieldGrams !== null && yieldGrams >= 0) {
      distributions.yieldGPlant.push(yieldGrams);
    }
  }

  return byStrain;
}

function addSourceRows(
  byStrain: Map<string, StrainDistributions>,
  rows: SourceDistributionRow[]
): void {
  for (const row of rows) {
    const distributions = distributionsFor(byStrain, row.strain_id);

    for (const raw of row.sativa_values ?? []) {
      const sativa = finiteNumber(raw);
      if (sativa !== null && sativa >= 0 && sativa <= 100) {
        distributions.sativaPercent.push(sativa);
      }
    }

    for (const raw of row.duration_values ?? []) {
      const weeks = finiteNumber(raw);
      if (weeks !== null && weeks > 0) {
        distributions.durationWeeks.push(Number(weeks.toFixed(1)));
      }
    }

    for (const raw of row.height_values ?? []) {
      const height = finiteNumber(raw);
      if (height !== null && height > 0) {
        distributions.heightCm.push(height);
      }
    }

    for (const raw of row.yield_indoor_plant_values ?? []) {
      const yieldGrams = finiteNumber(raw);
      if (yieldGrams !== null && yieldGrams >= 0) {
        distributions.yieldGPlant.push(yieldGrams);
      }
    }
  }
}

const BASE_QUERY = `
  select o.strain_id,
         s.seed_type,
         o.environment,
         o.sativa_perceived_pct,
         o.cycle_days,
         o.flower_days,
         o.mature_height_cm,
         o.yield_g_per_plant
    from strain_opinions o
    join strains s on s.id = o.strain_id
   where o.origin = 'user'
     and o.status = 'approved'
     and o.deleted_at is null
`;

const SOURCE_QUERY = `
  select strain_id,
         sativa_values,
         duration_values,
         height_values,
         yield_indoor_plant_values
    from strain_source_stats
`;

export async function getAllStrainDistributions(): Promise<
  Map<string, StrainDistributions>
> {
  const [rows, sourceRows] = await Promise.all([
    query<DistributionRow>(BASE_QUERY),
    query<SourceDistributionRow>(SOURCE_QUERY),
  ]);
  const byStrain = groupRows(rows);
  addSourceRows(byStrain, sourceRows);
  return byStrain;
}

export async function getStrainDistributions(
  strainId: string
): Promise<StrainDistributions> {
  const [rows, sourceRows] = await Promise.all([
    query<DistributionRow>(`${BASE_QUERY} and o.strain_id = $1`, [strainId]),
    query<SourceDistributionRow>(
      `${SOURCE_QUERY} where strain_id = $1`,
      [strainId]
    ),
  ]);
  const byStrain = groupRows(rows);
  addSourceRows(byStrain, sourceRows);
  return byStrain.get(strainId) ?? emptyDistributions();
}
