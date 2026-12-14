/**
 * Finder scoring — pure functions, no I/O.
 *
 * Every score is 0..1 and every result carries a per-trait breakdown, so the
 * UI can explain *why* a strain matched. That explainability is a product
 * requirement: matches must never look like unexplained magic.
 *
 * Semantics follow the designer's intent, not the mockup's hardcoded numbers.
 * The mockup's thresholds were tuned against 46 strains; they are recorded
 * here as named constants so they can be retuned with evidence.
 */

import { strainSimilarity } from './similarity';

export type TraitType =
  | 'flavor'
  | 'effects'
  | 'ease'
  | 'duration'
  | 'yield'
  | 'height'
  | 'autoflower'
  | 'low-odor';

export interface Criterion {
  type: TraitType;
  values: string[];
}

export interface StrainProfile {
  id: string;
  seedType: string | null;
  sativaRatio: number | null;
  odorLevel: string | null;
  easeEasy: number | null;
  easeHard: number | null;
  durationWeeks: number | null;
  heightCm: number | null;
  yieldIndoorGm2: number | null;
  yieldOutdoorGPlant: number | null;
  /** Canonical trait weights, e.g. { 'flavor:berries': 14 }. */
  traits: Record<string, number>;
}

export interface MatchResult {
  strainId: string;
  /** Presentation band, 42..98. A calibrated projection, not a probability. */
  matchPercent: number;
  traitScores: Partial<Record<TraitType, number>>;
}

/** Share of a family's mentions a strain must reach to score a perfect 1.0. */
const FLAVOR_STRONG_SHARE = 32;
const EFFECT_STRONG_SHARE = 20;

/** Match percentages are displayed inside this band. */
const BAND_MIN = 42;
const BAND_MAX = 98;
const BAND_OFFSET = 38;
const BAND_SPAN = 61;

const clamp = (value: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, value));

function sumFamily(
  traits: Record<string, number>,
  family: string,
  keys: string[]
): { chosen: number; total: number; peak: number } {
  let chosen = 0;
  let total = 0;
  let peak = 0;
  const selected = new Set(keys);

  for (const [key, value] of Object.entries(traits)) {
    if (!key.startsWith(`${family}:`)) continue;
    total += value;
    if (value > peak) peak = value;
    if (selected.has(key)) chosen += value;
  }

  return { chosen, total, peak };
}

function scoreFlavor(profile: StrainProfile, values: string[]): number {
  if (values.length === 0) return 0.5;
  const { chosen, total } = sumFamily(
    profile.traits,
    'flavor',
    values.map((v) => `flavor:${v}`)
  );
  if (total === 0) return 0.1;
  const share = (chosen / total) * 100;
  return clamp(share / FLAVOR_STRONG_SHARE);
}

function scoreEffects(profile: StrainProfile, values: string[]): number {
  if (values.length === 0) return 0.5;
  const keys = values.map((v) => `effect:${v}`);
  const { chosen, total, peak } = sumFamily(profile.traits, 'effect', keys);
  if (total === 0) return 0.1;

  const share = (chosen / total) * 100;
  // Average two signals: how much of the strain's effect profile lands on the
  // requested effects, and how prominent the strongest requested effect is
  // relative to the strain's own top effect.
  const shareScore = clamp(share / EFFECT_STRONG_SHARE);
  const strength =
    peak > 0
      ? Math.max(
          ...keys.map((key) => clamp((profile.traits[key] ?? 0) / peak))
        )
      : 0;

  return clamp(0.5 * shareScore + 0.5 * strength);
}

function scoreEase(profile: StrainProfile): number {
  const easy = profile.easeEasy ?? 0;
  const hard = profile.easeHard ?? 0;
  return clamp(easy / 92 - (hard / 100) * 0.4, 0.1, 1);
}

function scoreDuration(profile: StrainProfile, values: string[]): number {
  const weeks = profile.durationWeeks ?? 12;
  const preference = values[0] ?? 'standard';

  if (preference === 'express') return clamp((11.5 - weeks) / 4.2, 0.1, 1);
  if (preference === 'fast')
    return clamp(1 - Math.abs(weeks - 9.2) / 3.5, 0.2, 1);
  return clamp((13 - weeks) / 6, 0.15, 1);
}

function scoreYield(profile: StrainProfile, values: string[]): number {
  const preference = values[0] ?? 'either';

  if (preference === 'outdoor') {
    return clamp(((profile.yieldOutdoorGPlant ?? 0) - 60) / 1450, 0.15, 1);
  }

  return clamp(((profile.yieldIndoorGm2 ?? 0) - 200) / 480, 0.15, 1);
}

function scoreHeight(profile: StrainProfile, values: string[]): number {
  const cm = profile.heightCm ?? 110;
  const preference = values[0] ?? 'tent';

  if (preference === 'micro') return clamp((125 - cm) / 68, 0.1, 1);
  if (preference === 'tent') return clamp(1 - Math.abs(cm - 98) / 55, 0.2, 1);
  return clamp((150 - cm) / 90, 0.15, 1);
}

function scoreAutoflower(profile: StrainProfile): number {
  return profile.seedType === 'Autoflower' ? 1 : 0.22;
}

function scoreLowOdor(profile: StrainProfile): number {
  if (profile.odorLevel === 'low') return 1;
  if (profile.odorLevel === 'medium') return 0.56;
  return 0.18;
}

export function scoreCriterion(
  profile: StrainProfile,
  criterion: Criterion
): number {
  switch (criterion.type) {
    case 'flavor':
      return scoreFlavor(profile, criterion.values);
    case 'effects':
      return scoreEffects(profile, criterion.values);
    case 'ease':
      return scoreEase(profile);
    case 'duration':
      return scoreDuration(profile, criterion.values);
    case 'yield':
      return scoreYield(profile, criterion.values);
    case 'height':
      return scoreHeight(profile, criterion.values);
    case 'autoflower':
      return scoreAutoflower(profile);
    case 'low-odor':
      return scoreLowOdor(profile);
  }
}

export function toMatchPercent(average: number): number {
  const raw = BAND_OFFSET + average * BAND_SPAN;
  return Math.round(Math.min(BAND_MAX, Math.max(BAND_MIN, raw)));
}

/**
 * Ranks candidates by the mean of their per-criterion scores.
 *
 * When a reference strain is supplied the ranking blends two signals: the
 * criteria the user chose, and intrinsic similarity to the reference. Explicit
 * criteria dominate (65/35), so answering questions narrows the field while the
 * reference still shapes what surfaces. A reference run with no criteria ranks
 * purely by similarity — naming a strain is itself a preference.
 *
 * Criteria are unweighted within the criteria half. Weighting by revealed
 * priority (profile_category_priority) is a later increment and must stay
 * explainable when it arrives.
 */
export function rankMatches(
  profiles: StrainProfile[],
  criteria: Criterion[],
  reference?: StrainProfile
): MatchResult[] {
  if (criteria.length === 0 && !reference) return [];

  const candidates = reference
    ? profiles.filter((profile) => profile.id !== reference.id)
    : profiles;

  return candidates
    .map((profile) => {
      const traitScores: Partial<Record<TraitType, number>> = {};
      let criteriaAverage = 0;

      for (const criterion of criteria) {
        const score = scoreCriterion(profile, criterion);
        traitScores[criterion.type] = score;
        criteriaAverage += score;
      }

      if (criteria.length > 0) criteriaAverage /= criteria.length;

      let combined: number;

      if (!reference) {
        combined = criteriaAverage;
      } else if (criteria.length === 0) {
        combined = strainSimilarity(reference, profile);
      } else {
        combined = criteriaAverage * 0.65 + strainSimilarity(reference, profile) * 0.35;
      }

      return {
        strainId: profile.id,
        matchPercent: toMatchPercent(combined),
        traitScores,
      };
    })
    .sort((a, b) => b.matchPercent - a.matchPercent);
}
