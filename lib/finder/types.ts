/**
 * Client-safe finder types.
 *
 * Kept out of `candidates.ts` because that module is `server-only`; both the
 * API routes and the client component need these shapes.
 */

/** Grower-reported ease split. The three shares sum to 100. */
export interface EaseBreakdown {
  easy: number;
  medium: number;
  hard: number;
}

/** Odor chart split: weaker aggregates early-flower "none" and "weak". */
export interface OdorBreakdown {
  weaker: number;
  average: number;
  stronger: number;
}

/**
 * Raw approved grower measurements behind a strain's ridge charts.
 *
 * The catalog keeps one summary value per trait for scoring, but the ridge
 * charts should show the real distribution when opinions carry individual
 * measurements: repeated values cluster into peaks and outliers leave smaller
 * bumps, instead of a single synthetic bell curve around the summary.
 */
export interface StrainDistributions {
  /** Perceived sativa share (0–100) from approved opinions. */
  sativaPercent: number[];
  /** Weeks on the strain's own clock: seed-to-harvest or flowering. */
  durationWeeks: number[];
  yieldGPlant: number[];
  heightCm: number[];
}

export interface FinderStrainSummary {
  id: string;
  breederSlug: string;
  slug: string;
  name: string;
  breeder: string;
  breederCode: string;
  seedType: string | null;
  /** Sativa share, 0–100. Huber-adjusted consensus from approved opinions. */
  sativaRatio: number | null;
  /**
   * Catalog duration in weeks. Its meaning depends on `seedType`: seed-to-
   * harvest for autoflowers, flowering time for photoperiods. Compare speed
   * across types through `weeksToHarvest`, never on this number directly.
   */
  durationWeeks: number | null;
  /**
   * Yield in grams per plant indoors, the metric the profile chart shows;
   * ranking levels it across seed types through `levelYieldGPlant`.
   */
  yieldGPlant: number | null;
  /** Plant height indoors in centimetres, from seed to harvest. */
  heightCm: number | null;
  /**
   * Catalog odor level during early flower: "low", "medium" or "high".
   * The odor chart reads it; the catalog does not store a detailed
   * smell-during-flowering breakdown.
   */
  odorLevel: string | null;
  /**
   * Canonical trait weights (`flavor:citrus`, `effect:sleepy`) for the charts.
   *
   * Optional because search suggestions do not need them: the heavier trait
   * payload is only attached to matches and to the resolved reference.
   */
  traits?: Record<string, number>;
  /**
   * Ease-of-growing split for the ease chart. Optional for the same reason as
   * `traits`: suggestions are a name and a breeder, not a profile.
   */
  ease?: EaseBreakdown | null;
  /**
   * Approved individual measurements behind the ridge charts. Optional so
   * search suggestions remain lightweight; matches and resolved references
   * carry it.
   */
  distributions?: StrainDistributions;
}

export interface FinderMatchRow extends FinderStrainSummary {
  strainId: string;
  rating: number | null;
  matchPercent: number;
  traitScores: Partial<Record<string, number>>;
}

export interface FinderMatchesResponse {
  matches: FinderMatchRow[];
  total: number;
  reference: FinderStrainSummary | null;
}
