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

export interface FinderStrainSummary {
  id: string;
  breederSlug: string;
  slug: string;
  name: string;
  breeder: string;
  breederCode: string;
  seedType: string | null;
  /** Sativa share, 0–100. The balance chart and balance highlights read this. */
  sativaRatio: number | null;
  /**
   * Catalog duration in weeks. Its meaning depends on `seedType`: seed-to-
   * harvest for autoflowers, flowering time for photoperiods. Compare speed
   * across types through `weeksToHarvest`, never on this number directly.
   */
  durationWeeks: number | null;
  /**
   * Yield in grams per plant, the one yield metric the catalog uses for indoor
   * and outdoor grows alike. Charts show it directly; ranking levels it across
   * seed types through `levelYieldGPlant`.
   */
  yieldGPlant: number | null;
  /** Plant height in centimetres, from seed to harvest. */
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
