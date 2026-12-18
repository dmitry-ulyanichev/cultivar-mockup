import 'server-only';
import {
  loadScoringCandidates,
  toSummary,
  type FinderCandidate,
} from './finder/candidates';
import type { FinderStrainSummary } from './finder/types';
import { strainSimilarity } from './finder/similarity';

/**
 * Similar strains for the profile page.
 *
 * Reuses the finder's intrinsic similarity so "similar" means the same thing
 * on both surfaces: flavour and effect profiles dominate, with sativa balance,
 * duration, ease and seed type contributing smaller shares. Comparison notes
 * explain the match in plain language.
 */

export interface SimilarStrainNote {
  label: string;
  tone: 'positive' | 'negative' | 'neutral';
}

export interface SimilarStrain {
  id: string;
  breederSlug: string;
  slug: string;
  name: string;
  breeder: string;
  breederCode: string;
  seedType: string | null;
  /** Sativa share, 0–100, for the similar-list balance readout. */
  sativaRatio: number | null;
  rating: number | null;
  matchPercent: number;
  notes: SimilarStrainNote[];
  /** Full chart-ready summary for the profile's chart-by-chart comparison. */
  summary: FinderStrainSummary;
}

const ODOR_RANK: Record<string, number> = {
  low: 1,
  medium: 2,
  high: 3,
};

const odorRank = (value: string | null) =>
  value === null ? null : (ODOR_RANK[value.toLowerCase()] ?? null);

function buildComparisonNotes(
  base: FinderCandidate,
  candidate: FinderCandidate
): SimilarStrainNote[] {
  const notes: SimilarStrainNote[] = [];

  if (base.sativaRatio !== null && candidate.sativaRatio !== null) {
    if (candidate.sativaRatio - base.sativaRatio >= 15) {
      notes.push({ label: 'More Sativa-like', tone: 'neutral' });
    } else if (base.sativaRatio - candidate.sativaRatio >= 15) {
      notes.push({ label: 'More Indica-like', tone: 'neutral' });
    }
  }

  if (
    base.seedType !== null &&
    candidate.seedType !== null &&
    candidate.seedType !== base.seedType
  ) {
    notes.push({
      label: candidate.seedType === 'Autoflower' ? 'Autoflower' : 'Photoperiod',
      tone: 'neutral',
    });
  }

  // Positive notes.
  if (
    base.rating !== null &&
    candidate.rating !== null &&
    candidate.rating > base.rating + 0.05
  ) {
    notes.push({ label: 'Higher-Rated', tone: 'positive' });
  }
  if (candidate.popularityViews > base.popularityViews * 1.15) {
    notes.push({ label: 'More Popular', tone: 'positive' });
  }

  // Duration clocks differ by seed type, so only compare within one type.
  if (
    base.durationWeeks !== null &&
    candidate.durationWeeks !== null &&
    base.seedType === candidate.seedType
  ) {
    if (base.durationWeeks - candidate.durationWeeks >= 0.8) {
      notes.push({ label: 'Shorter Cycle', tone: 'positive' });
    }
  }

  const baseOdor = odorRank(base.odorLevel);
  const candidateOdor = odorRank(candidate.odorLevel);
  if (baseOdor !== null && candidateOdor !== null && candidateOdor < baseOdor) {
    notes.push({ label: 'Lower Odor', tone: 'positive' });
  }

  if (
    base.easeEasy !== null &&
    candidate.easeEasy !== null &&
    candidate.easeEasy - base.easeEasy >= 10
  ) {
    notes.push({ label: 'Easier to Grow', tone: 'positive' });
  }

  // Yield notes follow the yield the profile shows (grams per plant).
  if (
    base.yieldOutdoorGPlant !== null &&
    candidate.yieldOutdoorGPlant !== null
  ) {
    if (candidate.yieldOutdoorGPlant - base.yieldOutdoorGPlant >= 70) {
      notes.push({ label: 'Higher Yield', tone: 'positive' });
    }
  }

  // Negative / trade-off notes.
  if (
    base.heightCm !== null &&
    candidate.heightCm !== null &&
    candidate.heightCm - base.heightCm >= 18
  ) {
    notes.push({ label: 'Taller Plants', tone: 'negative' });
  }

  if (
    base.yieldOutdoorGPlant !== null &&
    candidate.yieldOutdoorGPlant !== null &&
    base.yieldOutdoorGPlant - candidate.yieldOutdoorGPlant >= 70
  ) {
    notes.push({ label: 'Lower Yield', tone: 'negative' });
  }

  if (
    base.durationWeeks !== null &&
    candidate.durationWeeks !== null &&
    base.seedType === candidate.seedType &&
    candidate.durationWeeks - base.durationWeeks >= 1.2
  ) {
    notes.push({ label: 'Longer Cycle', tone: 'negative' });
  }

  if (baseOdor !== null && candidateOdor !== null && candidateOdor > baseOdor) {
    notes.push({ label: 'Stronger Odor', tone: 'negative' });
  }

  return notes.slice(0, 4);
}

export async function getSimilarCatalogStrains(
  strainId: string,
  limit = 5
): Promise<SimilarStrain[]> {
  const candidates = await loadScoringCandidates();
  const base = candidates.find((candidate) => candidate.id === strainId);
  if (!base) return [];

  return candidates
    .filter((candidate) => candidate.id !== base.id)
    .map((candidate) => {
      const similarity = strainSimilarity(base, candidate);
      const matchPercent = Math.round(
        Math.max(58, Math.min(96, 42 + similarity * 55))
      );
      return {
        id: candidate.id,
        breederSlug: candidate.breederSlug,
        slug: candidate.slug,
        name: candidate.name,
        breeder: candidate.breeder,
        breederCode: candidate.breederCode,
        seedType: candidate.seedType,
        sativaRatio: candidate.sativaRatio,
        rating: candidate.rating,
        matchPercent,
        notes: buildComparisonNotes(base, candidate),
        summary: toSummary(candidate),
      };
    })
    .sort(
      (a, b) =>
        b.matchPercent - a.matchPercent ||
        (b.rating ?? 0) - (a.rating ?? 0) ||
        a.name.localeCompare(b.name)
    )
    .slice(0, limit);
}
