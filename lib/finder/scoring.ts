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
import {
  canCompareSpeed,
  durationScore,
  weeksToHarvest,
} from './duration';
import { seedTypeFilter } from './seed-type';
import { levelHeightCm, levelYieldGPlant } from './grow';

export type TraitType =
  | 'flavor'
  | 'effects'
  | 'balance'
  | 'ease'
  | 'duration'
  | 'yield'
  | 'height'
  | 'autoflower'
  | 'photoperiod'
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

/** Extra facts a criterion may need beyond the strain being scored. */
export interface ScoreContext {
  /** Seed type of the reference strain, when the run names one. */
  referenceSeedType?: string | null;
  /** True when the run named a reference strain. */
  hasReference?: boolean;
  /**
   * True when both seed types remain eligible. Only then does a type lean
   * change anything: with a single type left, every candidate already matches.
   */
  mixedSeedTypes?: boolean;
}

/**
 * A small explicit edge for autoflowers when no reference pins a type.
 *
 * The shared clock already puts most autos ahead; this makes "fastest possible"
 * say what it means. Small on purpose: a fast photoperiod must still beat a slow
 * autoflower, or the ranking would be pretending that type decides speed.
 */
const MIXED_AUTO_LEAN = 0.1;

/**
 * How far a same-type candidate is nudged ahead when both seed types are
 * eligible and a reference named its type.
 *
 * The shared clock is honest but blunt: photoperiods pay a four-week veg tax, so
 * a speed-only ranking stays full of autoflowers even when the reference is a
 * photoperiod. This lean is deliberately large enough to put the reference's own
 * type back in front — about 2.8 weeks on the speed curve — because "fast like
 * the one I already grow" is the question the user is asking. It is still only a
 * lean: a 15-week same-type cycle still loses to a genuinely fast 9-week one.
 *
 * With no reference there is no lean. Converting photoperiods to a harvest clock
 * already puts most of them behind the faster autos, and a bonus on top would
 * double-count the same assumption.
 */
const REFERENCE_TYPE_LEAN = 0.35;

/**
 * Diminishing-returns scale for trait shares, replacing a hard cap.
 *
 * A term like `share / 32` clamped at 1 means every strain at or above 32% is
 * indistinguishable: eight strains tied at 98% while the best (44%) ranked 8th.
 * This curve is monotonic and never flat, so 32% and 44% stay ordered:
 *
 *   score = 1 - e^(-share / SCALE)
 *
 * SCALE is the share that scores ~63% (1 - 1/e), i.e. "about two thirds good".
 * The constants are expectations to tune, not laws; exposure for tuning is the
 * planned admin knobs.
 */
const FLAVOR_SCALE_SHARE = 16;
const EFFECT_SCALE_SHARE = 9;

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

/** Monotonic 0..1 score for a share percentage; never saturates. */
const shareScore = (sharePercent: number, scaleShare: number) =>
  clamp(1 - Math.exp(-Math.max(0, sharePercent) / scaleShare));

function scoreFlavor(profile: StrainProfile, values: string[]): number {
  if (values.length === 0) return 0.5;
  const { chosen, total } = sumFamily(
    profile.traits,
    'flavor',
    values.map((v) => `flavor:${v}`)
  );
  if (total === 0) return 0.1;
  return shareScore((chosen / total) * 100, FLAVOR_SCALE_SHARE);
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
  const coverage = shareScore(share, EFFECT_SCALE_SHARE);
  const strength =
    peak > 0
      ? Math.max(
          ...keys.map((key) => clamp((profile.traits[key] ?? 0) / peak))
        )
      : 0;

  return clamp(0.5 * coverage + 0.5 * strength);
}

/**
 * Sativa/indica position, where the value is the target sativa percentage.
 *
 * `sativaRatio` is already a sativa share (Durban Poison = 90), so no
 * inversion is needed. Linear distance is the honest measure here: 50/50 is
 * genuinely equidistant between a 40% and a 60% strain. A missing ratio
 * contributes a neutral 0.5, because "unknown" must not rank below "known and
 * wrong".
 */
function scoreBalance(profile: StrainProfile, values: string[]): number {
  const target = Number(values[0] ?? '50');
  if (!Number.isFinite(target)) return 0.5;

  if (profile.sativaRatio === null) return 0.5;

  return clamp(1 - Math.abs(profile.sativaRatio - target) / 100, 0.05, 1);
}

function scoreEase(profile: StrainProfile): number {
  const easy = profile.easeEasy ?? 0;
  const hard = profile.easeHard ?? 0;
  return clamp(easy / 92 - (hard / 100) * 0.4, 0.1, 1);
}

/**
 * Fast growing, measured on the seed-to-harvest clock.
 *
 * `duration_weeks` means different things per seed type, so the raw number is
 * never scored directly — see `weeksToHarvest`. When both types are eligible a
 * lean is applied: toward the reference's type when there is one, otherwise a
 * small nudge toward autoflowers. See `MIXED_AUTO_LEAN` /
 * `REFERENCE_TYPE_LEAN`.
 */
function scoreDuration(profile: StrainProfile, context: ScoreContext): number {
  const total = weeksToHarvest(profile.seedType, profile.durationWeeks);
  if (total === null) return 0.5;

  const speed = durationScore(total);

  if (!context.mixedSeedTypes) return speed;

  if (!context.hasReference) {
    return clamp(
      speed + (profile.seedType === 'Autoflower' ? MIXED_AUTO_LEAN : 0)
    );
  }

  const sameTypeAsReference =
    Boolean(context.referenceSeedType) &&
    context.referenceSeedType === profile.seedType;

  return clamp(speed + (sameTypeAsReference ? REFERENCE_TYPE_LEAN : 0));
}

/**
 * High yield, on the levelled g/plant scale.
 *
 * Yield is stored in grams per plant for every strain, indoor and outdoor
 * alike, so the only cross-type issue is that photoperiods' grams are
 * systematically larger. `levelYieldGPlant` rescales each type toward the
 * photoperiod norm by the parity factor before the curve is applied, so an
 * outstanding autoflower can still outrank an ordinary photoperiod while the
 * biggest plants keep their lead.
 *
 * The curve has diminishing returns (the same shape as the flavor/effect
 * scores): 150 g/plant scores the floor, 1700 g reaches the top, and the square
 * root keeps the gap between 800 g and 1600 g from flattening everything below
 * it into the same score. A linear curve calibrated on the top of the catalog
 * left every autoflower under the display floor and tied most photoperiods at
 * 1, which would make "High yield" a list of arbitrary photoperiods.
 */
const YIELD_CURVE_FLOOR_G = 150;
const YIELD_CURVE_TOP_G = 1700;

function scoreYield(profile: StrainProfile): number {
  const grams = levelYieldGPlant(profile.seedType, profile.yieldOutdoorGPlant);
  if (grams === null) return 0.5;
  const progress = (grams - YIELD_CURVE_FLOOR_G) / (YIELD_CURVE_TOP_G - YIELD_CURVE_FLOOR_G);
  if (progress <= 0) return 0.15;
  return clamp(0.15 + 0.85 * Math.sqrt(progress), 0.15, 1);
}

/**
 * Compact height, on the levelled centimetre scale.
 *
 * Lower is better. `levelHeightCm` rescales a photoperiod's centimetres toward
 * the autoflower norm, so a taller type is not punished for its type. The curve
 * is the mockup's: 150 cm scores the floor, every 90 cm below that is worth a
 * point, and the floor is 0.15 rather than 0 so a tall plant still degrades
 * gracefully rather than being indistinguishable from missing data.
 */
function scoreHeight(profile: StrainProfile): number {
  const cm = levelHeightCm(profile.seedType, profile.heightCm);
  if (cm === null) return 0.5;
  return clamp((150 - cm) / 90, 0.15, 1);
}

function scoreAutoflower(profile: StrainProfile): number {
  return profile.seedType === 'Autoflower' ? 1 : 0.22;
}

/**
 * Photoperiod only. Symmetric with `scoreAutoflower`, and in practice a hard
 * filter in `rankMatches`; the score exists so the criterion is explainable and
 * so a mixed run cannot smuggle autoflowers back in through averaging.
 */
function scorePhotoperiod(profile: StrainProfile): number {
  return profile.seedType === 'Photoperiod' ? 1 : 0.22;
}

function scoreLowOdor(profile: StrainProfile): number {
  if (profile.odorLevel === 'low') return 1;
  if (profile.odorLevel === 'medium') return 0.56;
  return 0.18;
}

export function scoreCriterion(
  profile: StrainProfile,
  criterion: Criterion,
  context: ScoreContext = {}
): number {
  switch (criterion.type) {
    case 'flavor':
      return scoreFlavor(profile, criterion.values);
    case 'effects':
      return scoreEffects(profile, criterion.values);
    case 'ease':
      return scoreEase(profile);
    case 'duration':
      return scoreDuration(profile, context);
    case 'yield':
      return scoreYield(profile);
    case 'height':
      return scoreHeight(profile);
    case 'autoflower':
      return scoreAutoflower(profile);
    case 'photoperiod':
      return scorePhotoperiod(profile);
    case 'low-odor':
      return scoreLowOdor(profile);
    case 'balance':
      return scoreBalance(profile, criterion.values);
  }
}

export function toMatchPercent(average: number): number {
  const raw = BAND_OFFSET + average * BAND_SPAN;
  return Math.round(Math.min(BAND_MAX, Math.max(BAND_MIN, raw)));
}

/**
 * How prominent the chosen traits are inside a strain's own profile.
 *
 * Returns the best rank (0 = that strain's top note) among the values the user
 * picked, or the family size when the strain lacks every chosen value. Lower is
 * more prominent.
 *
 * Why this exists: share alone cannot separate two strains where the same note
 * is 24% of each profile but is the leading note in one and a supporting note in
 * the other. It is a tiebreaker only — it never changes a match percentage.
 */
function criterionProminence(
  profile: StrainProfile,
  criterion: Criterion
): number {
  const family =
    criterion.type === 'flavor'
      ? 'flavor'
      : criterion.type === 'effects'
        ? 'effect'
        : null;

  if (!family) return 0;

  const entries = Object.entries(profile.traits)
    .filter(([key]) => key.startsWith(`${family}:`))
    .sort((a, b) => b[1] - a[1]);

  let best = entries.length;
  for (const value of criterion.values) {
    const index = entries.findIndex(([key]) => key === `${family}:${value}`);
    if (index >= 0 && index < best) best = index;
  }
  return best;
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
 * Seed type is a filter, not a scoring signal: "Autoflowers only" must exclude
 * photoperiods outright rather than out-vote them inside an average. Both type
 * criteria together describe the union ("auto or photo"), which is no
 * restriction at all, so that case keeps every type.
 *
 * Yield and height are scored across types through the parity factors in
 * `grow.ts`: each type's typical is partially levelled toward the other before
 * the curve applies, so mixed runs are not automatically one type's list. Unlike
 * speed, they stay in the ranking average even when the run forces the opposite
 * type from its reference — there is no second clock to protect them from, only
 * a scale that the parity factor already handles.
 *
 * Criteria are unweighted within the criteria half. Weighting by revealed
 * priority (profile_category_priority) is a later increment and must stay
 * explainable when it arrives.
 *
 * Sort order is deliberate:
 *
 *   1. Unrounded score. Sorting on the displayed integer let a 36% share rank
 *      above a 38% one when both rounded to the same percentage.
 *   2. Prominence. Genuine ties break toward the strain where the chosen note
 *      leads its profile rather than merely appearing in it.
 *
 * Neither step changes what the UI displays; they decide order among equals.
 */
export function rankMatches(
  profiles: StrainProfile[],
  criteria: Criterion[],
  reference?: StrainProfile
): MatchResult[] {
  if (criteria.length === 0 && !reference) return [];

  const filter = seedTypeFilter(criteria);

  const candidates = profiles.filter((profile) => {
    if (reference && profile.id === reference.id) return false;
    return filter === null || profile.seedType === filter;
  });

  // Cross-type speed cannot be read against the reference: an autoflower's
  // seed-to-harvest weeks and a photoperiod's flowering weeks are different
  // units. When the run forces the opposite type, rank on the other criteria.
  const speedComparable = canCompareSpeed(reference?.seedType ?? null, filter);

  const context: ScoreContext = {
    referenceSeedType: reference?.seedType ?? null,
    hasReference: Boolean(reference),
    mixedSeedTypes: filter === null,
  };

  const scored = candidates.map((profile) => {
    const traitScores: Partial<Record<TraitType, number>> = {};
    let criteriaAverage = 0;
    let scoredCount = 0;
    let prominence = 0;

    for (const criterion of criteria) {
      const skipSpeed =
        criterion.type === 'duration' && !speedComparable;

      // Score every criterion for the explanation, but only the comparable
      // ones decide the average.
      const score = scoreCriterion(profile, criterion, context);
      traitScores[criterion.type] = score;

      if (!skipSpeed) {
        criteriaAverage += score;
        scoredCount += 1;
        prominence += criterionProminence(profile, criterion);
      }
    }

    if (scoredCount > 0) {
      criteriaAverage /= scoredCount;
      prominence /= scoredCount;
    }

    let combined: number;

    if (!reference) {
      combined = criteriaAverage;
    } else if (scoredCount === 0) {
      // Nothing comparable left to score: similarity to the reference is the
      // only honest signal ("closest match in the other traits").
      combined = strainSimilarity(reference, profile);
    } else {
      combined =
        criteriaAverage * 0.65 + strainSimilarity(reference, profile) * 0.35;
    }

    return {
      strainId: profile.id,
      combined,
      prominence,
      matchPercent: toMatchPercent(combined),
      traitScores,
    };
  });

  return scored
    .sort(
      (a, b) =>
        b.combined - a.combined ||
        a.prominence - b.prominence ||
        b.matchPercent - a.matchPercent
    )
    .map(({ strainId, matchPercent, traitScores }) => ({
      strainId,
      matchPercent,
      traitScores,
    }));
}
