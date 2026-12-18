import 'server-only';
import { query } from '@/lib/db';
import {
  getAllStrainDistributions,
  getStrainDistributions,
} from '@/lib/strain-distributions';
import { getEffectiveSativaRatio } from './balance';
import { sampleQuantile } from './charts';
import type { StrainProfile } from './scoring';
import type {
  EaseBreakdown,
  FinderStrainSummary,
  StrainDistributions,
} from './types';

/** Rounds a share and keeps the three parts summing to exactly 100. */
function toEaseBreakdown(
  easy: number | null,
  medium: number | null,
  hard: number | null
): EaseBreakdown | null {
  if (easy === null || medium === null || hard === null) return null;

  const total = easy + medium + hard;
  if (total <= 0) return null;

  const exact = [easy, medium, hard].map((value) => (value / total) * 100);
  const shares = exact.map((value) => Math.round(value));
  const remainder = 100 - shares.reduce((sum, value) => sum + value, 0);

  // Largest-remainder rounding, so the stacked bar always fills its track.
  if (remainder !== 0) {
    const order = exact
      .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
      .sort((a, b) => b.fraction - a.fraction);
    for (let i = 0; i < Math.abs(remainder); i += 1) {
      const target = order[i % order.length].index;
      shares[target] += remainder > 0 ? 1 : -1;
    }
  }

  return { easy: shares[0], medium: shares[1], hard: shares[2] };
}

interface TraitRow {
  strain_id: string;
  trait_key: string;
  weight: string;
}

interface StrainRow {
  id: string;
  slug: string;
  name: string;
  breeder: string;
  breeder_code: string;
  breeder_slug: string;
  seed_type: string | null;
  sativa_ratio: number | null;
  odor_level: string | null;
  ease_easy: string | null;
  ease_medium: string | null;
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
 * A strain as the finder scores it: the profile plus the summary fields the
 * results list shows.
 */
export interface FinderCandidate extends StrainProfile {
  breederSlug: string;
  slug: string;
  name: string;
  breeder: string;
  breederCode: string;
  rating: number | null;
  popularityViews: number;
  /** Grower-reported ease split, when the catalog has all three shares. */
  ease: EaseBreakdown | null;
  /** Individual approved measurements behind the ridge charts. */
  distributions: StrainDistributions;
}

const SELECT = `
  select s.id, s.slug, s.name,
         b.name as breeder, b.code as breeder_code, b.slug as breeder_slug,
         s.seed_type, s.sativa_ratio, s.odor_level,
         s.ease_easy, s.ease_medium, s.ease_hard,
         s.duration_weeks, s.height_cm, s.yield_indoor_g_m2,
         s.yield_outdoor_g_plant, s.rating, s.popularity_views
    from strains s
    join breeders b on b.id = s.breeder_id
`;

function toCandidate(
  row: StrainRow,
  traits: Record<string, number>,
  distributions: StrainDistributions
): FinderCandidate {
  const indoorHeightCm =
    distributions.heightCm.length > 0
      ? Number(sampleQuantile(distributions.heightCm, 0.5).toFixed(1))
      : num(row.height_cm);
  return {
    id: row.id,
    breederSlug: row.breeder_slug,
    slug: row.slug,
    name: row.name,
    breeder: row.breeder,
    breederCode: row.breeder_code,
    rating: num(row.rating),
    popularityViews: row.popularity_views,
    seedType: row.seed_type,
    sativaRatio: getEffectiveSativaRatio(
      row.sativa_ratio,
      distributions.sativaPercent
    ),
    odorLevel: row.odor_level,
    easeEasy: num(row.ease_easy),
    easeHard: num(row.ease_hard),
    durationWeeks: num(row.duration_weeks),
    heightCm: indoorHeightCm,
    yieldIndoorGm2: num(row.yield_indoor_g_m2),
    yieldOutdoorGPlant: num(row.yield_outdoor_g_plant),
    traits,
    ease: toEaseBreakdown(
      num(row.ease_easy),
      num(row.ease_medium),
      num(row.ease_hard)
    ),
    distributions,
  };
}

function groupTraits(rows: TraitRow[]) {
  const byStrain = new Map<string, Record<string, number>>();
  for (const row of rows) {
    const existing = byStrain.get(row.strain_id) ?? {};
    existing[row.trait_key] = Number(row.weight);
    byStrain.set(row.strain_id, existing);
  }
  return byStrain;
}

/**
 * Loads the whole catalog for scoring.
 *
 * At 46 strains the entire dataset is a few kilobytes, so scoring runs in
 * memory on the server. When the catalog grows into the thousands this must
 * change: push the scalar filters into SQL, page the candidates, and score only
 * the surviving rows. The scoring functions stay pure either way.
 */
export async function loadScoringCandidates(): Promise<FinderCandidate[]> {
  const [strains, traits, distributions] = await Promise.all([
    query<StrainRow>(SELECT),
    query<TraitRow>('select strain_id, trait_key, weight from strain_traits'),
    getAllStrainDistributions(),
  ]);

  const byStrain = groupTraits(traits);
  const empty: StrainDistributions = {
    sativaPercent: [],
    durationWeeks: [],
    yieldGPlant: [],
    heightCm: [],
  };
  return strains.map((row) =>
    toCandidate(
      row,
      byStrain.get(row.id) ?? {},
      distributions.get(row.id) ?? empty
    )
  );
}

/**
 * Loads one scoring candidate by id. Used for the reference strain, so a run
 * can be scored without shipping the catalog.
 */
export async function loadScoringCandidate(
  id: string
): Promise<FinderCandidate | null> {
  const rows = await query<StrainRow>(`${SELECT} and s.id = $1`, [id]);
  const row = rows[0];
  if (!row) return null;

  const [traits, distributions] = await Promise.all([
    query<TraitRow>(
      'select strain_id, trait_key, weight from strain_traits where strain_id = $1',
      [id]
    ),
    getStrainDistributions(id),
  ]);

  return toCandidate(
    row,
    groupTraits(traits).get(row.id) ?? {},
    distributions
  );
}

export function toSummary(candidate: FinderCandidate): FinderStrainSummary {
  const indoorYieldGPlant =
    candidate.distributions.yieldGPlant.length > 0
      ? Number(
          sampleQuantile(candidate.distributions.yieldGPlant, 0.5).toFixed(1)
        )
      : candidate.yieldOutdoorGPlant;
  return {
    id: candidate.id,
    breederSlug: candidate.breederSlug,
    slug: candidate.slug,
    name: candidate.name,
    breeder: candidate.breeder,
    breederCode: candidate.breederCode,
    seedType: candidate.seedType,
    sativaRatio: candidate.sativaRatio,
    durationWeeks: candidate.durationWeeks,
    yieldGPlant: indoorYieldGPlant,
    heightCm: candidate.heightCm,
    odorLevel: candidate.odorLevel,
    traits: candidate.traits,
    ease: candidate.ease,
    distributions: candidate.distributions,
  };
}

/**
 * Catalog search for the reference picker.
 *
 * Matches strain names only. Names that start with the term come first, then
 * substring matches, then by popularity. A single character is enough: the
 * catalog is small, and a 2–3 character minimum is a convention for expensive
 * server-side indexes, not a UX win. Empty term returns the most-viewed strains
 * so the dropdown is never blank.
 */
export async function searchStrains(
  term: string,
  limit = 8
): Promise<FinderStrainSummary[]> {
  const trimmed = term.trim();

  const rows = trimmed
    ? await query<{
        id: string;
        slug: string;
        breeder_slug: string;
        name: string;
        breeder: string;
        breeder_code: string;
        seed_type: string | null;
      }>(
        `select s.id, s.slug, b.slug as breeder_slug, s.name,
                b.name as breeder, b.code as breeder_code, s.seed_type
           from strains s
           join breeders b on b.id = s.breeder_id
          where s.name ilike '%' || $1 || '%'
          order by
            case when s.name ilike $1 || '%' then 0 else 1 end,
            s.popularity_views desc,
            s.name asc
          limit $2`,
        [trimmed, limit]
      )
    : await query<{
        id: string;
        slug: string;
        breeder_slug: string;
        name: string;
        breeder: string;
        breeder_code: string;
        seed_type: string | null;
      }>(
        `select s.id, s.slug, b.slug as breeder_slug, s.name,
                b.name as breeder, b.code as breeder_code, s.seed_type
           from strains s
           join breeders b on b.id = s.breeder_id
          order by s.popularity_views desc, s.name asc
          limit $1`,
        [limit]
      );

  return rows.map((row) => ({
    id: row.id,
    breederSlug: row.breeder_slug,
    slug: row.slug,
    name: row.name,
    breeder: row.breeder,
    breederCode: row.breeder_code,
    seedType: row.seed_type,
    sativaRatio: null,
    durationWeeks: null,
    yieldGPlant: null,
    heightCm: null,
    odorLevel: null,
  }));
}
