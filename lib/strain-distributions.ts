import 'server-only';
import { query } from '@/lib/db';
import type { StrainDistributions } from '@/lib/finder/types';

/**
 * Approved opinion measurements behind the ridge charts.
 *
 * Catalog rows keep one summary value per trait for scoring, which makes a
 * synthesized ridge look like a single smooth bell. The underlying opinions
 * carry the individual grower values (perceived balance, duration, height,
 * yield); passing those through lets the charts show actual clusters and small
 * local peaks instead of a curve invented around the summary.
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

const emptyDistributions = (): StrainDistributions => ({
  sativaPercent: [],
  durationWeeks: [],
  yieldGPlant: [],
  heightCm: [],
});

const finiteNumber = (value: string | number | null): number | null => {
  if (value === null) return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

function groupRows(
  rows: DistributionRow[]
): Map<string, StrainDistributions> {
  const byStrain = new Map<string, StrainDistributions>();

  for (const row of rows) {
    let distributions = byStrain.get(row.strain_id);
    if (!distributions) {
      distributions = emptyDistributions();
      byStrain.set(row.strain_id, distributions);
    }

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
      distributions.durationWeeks.push(
        Number((durationDays / 7).toFixed(1))
      );
    }

    // The profile's Indoor Plant Height chart excludes outdoor grows: outdoor
    // plants can be much taller for reasons the indoor comparison should not
    // inherit. Greenhouse and unspecified rows remain eligible.
    const height = finiteNumber(row.mature_height_cm);
    if (
      row.environment !== 'outdoor' &&
      height !== null &&
      height > 0
    ) {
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
   where o.status = 'approved'
     and o.deleted_at is null
`;

export async function getAllStrainDistributions(): Promise<
  Map<string, StrainDistributions>
> {
  const rows = await query<DistributionRow>(BASE_QUERY);
  return groupRows(rows);
}

export async function getStrainDistributions(
  strainId: string
): Promise<StrainDistributions> {
  const rows = await query<DistributionRow>(
    `${BASE_QUERY} and o.strain_id = $1`,
    [strainId]
  );
  return groupRows(rows).get(strainId) ?? emptyDistributions();
}
