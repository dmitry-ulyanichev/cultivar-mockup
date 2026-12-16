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

export interface FinderStrainSummary {
  id: string;
  legacyId: string;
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
