/**
 * Chart vocabulary and math for the finder's charts.
 *
 * Pure and client-safe: no I/O, no `server-only`. Strain traits arrive as the
 * same canonical keys the rest of the app uses (`flavor:citrus`,
 * `effect:sleepy`), so catalog data and user opinions stay one vocabulary.
 */

import type { EaseBreakdown, OdorBreakdown } from './types';
import { weeksToHarvest } from './duration';
import { seedTypeFilter } from './seed-type';
import {
  heightTypeRatio,
  levelHeightCm,
  levelYieldGPlant,
  yieldTypeRatio,
} from './grow';

export const FLAVOR_COLORS: Record<string, string> = {
  berries: '#9333EA',
  candy: '#FB7185',
  cheese: '#FACC15',
  chocolate: '#7F4F3E',
  citrus: '#F59E0B',
  buttery: '#F3E5AB',
  fuel: '#38BDF8',
  earthy: '#9A5423',
  floral: '#D4B8DF',
  fruity: '#F472B6',
  herbs: '#86EFAC',
  mint: '#2DD4BF',
  nutty: '#D6A679',
  pine: '#22A447',
  skunk: '#65A30D',
  sour: '#C4E538',
  sweet: '#EA580C',
  woody: '#B46218',
};

export const OTHER_FLAVOR_COLOR = '#64748B';

/**
 * Clockwise 8-effect dial: 12:00 Energetic, 3:00 Tingly, 6:00 Sleepy,
 * 9:00 Euphoric. The order maps the new schema's two axes onto the dial:
 * stimulating effects at the top, calm/sedated at the bottom, mental effects
 * on the left and physical effects on the right.
 */
export const EFFECT_CLOCK_ORDER = [
  'energetic',
  'social',
  'tingly',
  'couch-lock',
  'sleepy',
  'mellow',
  'euphoric',
  'creative',
] as const;

export const SECONDARY_EFFECT_KEYS = ['hungry', 'giggly'] as const;

export const ALL_EFFECT_KEYS = [
  ...EFFECT_CLOCK_ORDER,
  ...SECONDARY_EFFECT_KEYS,
];

export const titleCase = (value: string) =>
  value
    .split('-')
    .map((part) =>
      part.length === 0 ? part : part[0].toUpperCase() + part.slice(1)
    )
    .join('-');

/**
 * Round a computed SVG coordinate before it reaches React.
 *
 * Trig and kernel math (`Math.cos`, `Math.sin`, `Math.exp`) can differ in the
 * last bits between Node and the browser's JS engine. Those tiny differences
 * change serialized SVG attributes and trip hydration. A hundredth of a unit is
 * invisible at chart scale and stable across both engines.
 */
export function roundCoord(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/** Interpolated quantile over raw samples, matching SQL percentile_cont. */
export function sampleQuantile(values: number[], fraction: number): number {
  const sorted = values
    .filter((value) => Number.isFinite(value))
    .sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];

  const position = (sorted.length - 1) * Math.max(0, Math.min(1, fraction));
  const low = Math.floor(position);
  const high = Math.ceil(position);
  if (low === high) return sorted[low];
  return sorted[low] + (sorted[high] - sorted[low]) * (position - low);
}

const sumFamily = (traits: Record<string, number>, family: string) =>
  Object.entries(traits).reduce(
    (sum, [key, weight]) =>
      key.startsWith(`${family}:`) ? sum + Math.max(0, weight) : sum,
    0
  );

export interface FlavorItem {
  flavor: string;
  percent: number;
  exactPercent: number;
}

export function getSortedFlavors(traits: Record<string, number>): FlavorItem[] {
  const entries = Object.entries(traits).filter(
    ([key, weight]) => key.startsWith('flavor:') && weight > 0
  );
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  if (total <= 0) return [];

  return entries
    .map(([key, weight]) => {
      const exactPercent = (weight / total) * 100;
      return {
        flavor: key.slice('flavor:'.length),
        percent: Math.max(1, Math.round(exactPercent)),
        exactPercent,
      };
    })
    .sort((a, b) => b.exactPercent - a.exactPercent);
}

/**
 * Largest-remainder rounding so pie percentages always sum to 100.
 */
function roundPercentagesTo100(exactValues: number[]): number[] {
  if (exactValues.length === 0) return [];
  const floors = exactValues.map((value) => Math.floor(value));
  let remainder = 100 - floors.reduce((sum, value) => sum + value, 0);

  const ranked = exactValues
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction);

  const result = [...floors];
  for (let i = 0; i < ranked.length && remainder > 0; i++) {
    result[ranked[i].index] += 1;
    remainder -= 1;
  }
  return result;
}

export interface ChartFlavorItem extends FlavorItem {
  flavor: string;
  isOther?: boolean;
  otherBreakdown?: Array<{ flavor: string; percent: number }>;
}

/**
 * Chart-ready flavor breakdown: named notes at or above the threshold, plus
 * any note the user selected. Two or more minor notes fold into one "Other"
 * slice that keeps its exact breakdown.
 */
export function getChartFlavors(
  traits: Record<string, number>,
  highlighted: string[] = [],
  minPercent = 3
): ChartFlavorItem[] {
  const sorted = getSortedFlavors(traits);
  if (sorted.length === 0) return [];

  const major: FlavorItem[] = [];
  const minor: FlavorItem[] = [];

  for (const item of sorted) {
    if (item.exactPercent >= minPercent || highlighted.includes(item.flavor)) {
      major.push(item);
    } else {
      minor.push(item);
    }
  }

  // A single small note is clearer named than folded away.
  if (minor.length === 1) {
    major.push(minor[0]);
    minor.length = 0;
  }

  const combined = major.map((item) => item.exactPercent);
  const otherExact = minor.reduce((sum, item) => sum + item.exactPercent, 0);
  if (minor.length > 0) combined.push(otherExact);

  const rounded = roundPercentagesTo100(combined);

  const items: ChartFlavorItem[] = major.map((item, index) => ({
    ...item,
    percent: Math.max(1, rounded[index]),
  }));

  if (minor.length > 0) {
    items.push({
      flavor: 'other',
      exactPercent: otherExact,
      percent: rounded[rounded.length - 1],
      isOther: true,
      otherBreakdown: minor.map((item) => ({
        flavor: item.flavor,
        percent: Math.max(1, Math.round(item.exactPercent)),
      })),
    });
  }

  return items;
}

export interface EffectShare {
  effect: string;
  raw: number;
  percent: number;
  exactPercent: number;
}

/**
 * Share of each effect, measured against every effect the strain reports.
 * Secondary effects are included in the denominator, matching the mockup, so
 * the dial reads as a portion of the strain's whole profile.
 */
export function getEffectShares(
  traits: Record<string, number>
): Record<string, EffectShare> {
  const total = ALL_EFFECT_KEYS.reduce(
    (sum, effect) => sum + Math.max(0, traits[`effect:${effect}`] ?? 0),
    0
  );

  const result: Record<string, EffectShare> = {};
  for (const effect of ALL_EFFECT_KEYS) {
    const raw = Math.max(0, traits[`effect:${effect}`] ?? 0);
    const exactPercent = total > 0 ? (raw / total) * 100 : 0;
    result[effect] = {
      effect,
      raw,
      exactPercent,
      percent: raw === 0 ? 0 : Math.max(1, Math.round(exactPercent)),
    };
  }
  return result;
}

export function getSecondaryEffectShares(
  traits: Record<string, number>
): EffectShare[] {
  const shares = getEffectShares(traits);
  return SECONDARY_EFFECT_KEYS.map((effect) => shares[effect])
    .filter((item) => item.raw > 0)
    .sort((a, b) => b.exactPercent - a.exactPercent);
}

/**
 * A clean, shared outer-ring ceiling across the strains being compared, so two
 * radars are visually comparable rather than each auto-fitted to itself.
 */
export function getEffectRadarScaleMaxs(strains: Record<string, number>[]): number {
  let peak = 0;
  for (const traits of strains) {
    const shares = getEffectShares(traits);
    for (const effect of EFFECT_CLOCK_ORDER) {
      if (shares[effect].exactPercent > peak) peak = shares[effect].exactPercent;
    }
  }
  return Math.max(25, Math.min(100, Math.ceil(peak / 5) * 5));
}

export interface FinderHighlight {
  label: string;
  tone: 'positive' | 'negative';
}

/** A strain's raw speed data, as the catalog stores it. */
export interface SpeedFacts {
  seedType: string | null;
  durationWeeks: number | null;
}

/**
 * A strain's raw grow data, as the catalog stores it: g/plant and height in cm.
 * Both are absolute catalog numbers; the highlight logic decides whether a
 * cross-type comparison is meaningful.
 */
export interface GrowFacts {
  seedType: string | null;
  yieldGPlant: number | null;
  heightCm: number | null;
}

export interface RowHighlightInput {
  traits: Record<string, number>;
  criteria: { type: string; values: string[] }[];
  referenceTraits?: Record<string, number>;
  ease?: { easy: number } | null;
  referenceEase?: { easy: number } | null;
  speed?: SpeedFacts | null;
  referenceSpeed?: SpeedFacts | null;
  grow?: GrowFacts | null;
  referenceGrow?: GrowFacts | null;
}

/**
 * Rounds an ease split to integer percentages that sum to exactly 100.
 *
 * The stacked bar is a 100% bar: if the parts rounded to 99 the last segment
 * would leave a visible sliver of track, and if they rounded to 101 the row
 * would overflow its rounded corner. Largest-remainder keeps the bar honest and
 * the proportions intact.
 *
 * The catalog payload may already be integer shares, or may be raw weights;
 * either way the bar needs a split that closes.
 */
export function normalizeEase(ease: EaseBreakdown): EaseBreakdown {
  const keys: Array<keyof EaseBreakdown> = ['easy', 'medium', 'hard'];
  const clean = keys.map((key) => Math.max(0, ease[key] ?? 0));
  const total = clean.reduce((sum, value) => sum + value, 0);

  if (total <= 0) return { easy: 0, medium: 0, hard: 0 };

  const exact = clean.map((value) => (value / total) * 100);
  const parts = exact.map((value) => Math.floor(value));
  let remainder = 100 - parts.reduce((sum, value) => sum + value, 0);

  const order = exact
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction);

  for (let i = 0; remainder > 0; i += 1) {
    parts[order[i % order.length].index] += 1;
    remainder -= 1;
  }

  return { easy: parts[0], medium: parts[1], hard: parts[2] };
}

/**
 * Odor-level split for the comparison chart.
 *
 * The catalog stores one early-flower odor level per strain, not the mockup's
 * full four-way smell-during-flowering distribution. This ports the mockup's
 * fallback distribution for each level (`FALLBACK_SMELL_BY_ODOR`) and folds
 * its "none" and "weak" buckets into one "Weaker" share: an early-flower
 * report of no odor does not mean the plant stays odourless, only that it is
 * likely below average.
 */
const ODOR_LEVEL_COUNTS: Record<
  'low' | 'medium' | 'high',
  { weaker: number; average: number; stronger: number }
> = {
  // Mockup fallback counts: none+weak=72, medium=22, strong=6.
  low: { weaker: 72, average: 22, stronger: 6 },
  // none+weak=30, medium=50, strong=20.
  medium: { weaker: 30, average: 50, stronger: 20 },
  // none+weak=9, medium=28, strong=63.
  high: { weaker: 9, average: 28, stronger: 63 },
};

export function normalizeOdor(odorLevel: string | null): OdorBreakdown | null {
  if (!odorLevel) return null;
  const key = odorLevel.toLowerCase() as keyof typeof ODOR_LEVEL_COUNTS;
  const counts = ODOR_LEVEL_COUNTS[key];
  if (!counts) return null;

  const values = [counts.weaker, counts.average, counts.stronger];
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return null;

  const exact = values.map((value) => (value / total) * 100);
  const parts = exact.map((value) => Math.floor(value));
  let remainder = 100 - parts.reduce((sum, value) => sum + value, 0);
  const order = exact
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction);
  for (let i = 0; remainder > 0; i += 1) {
    parts[order[i % order.length].index] += 1;
    remainder -= 1;
  }

  return { weaker: parts[0], average: parts[1], stronger: parts[2] };
}

const flavorExactPercent = (traits: Record<string, number>, flavor: string) => {
  const total = sumFamily(traits, 'flavor');
  if (total <= 0) return 0;
  return ((traits[`flavor:${flavor}`] ?? 0) / total) * 100;
};

/**
 * Short "how is this different" labels for a collapsed match row.
 *
 * With a reference strain the labels are comparative ("More Citrus", "Less
 * Energetic"); without one they describe the strain outright ("Strong Citrus",
 * "No Herbs"). Thresholds are the mockup's, kept as named numbers so they can
 * be retuned rather than rediscovered.
 *
 * Ease is compared on the easy share, since that is the number the user is
 * asking about when they pick "Easy to grow" — a strain can be 70% easy and 5%
 * hard, or 70% easy and 30% hard, and only the second deserves a warning.
 *
 * Speed is compared on the seed-to-harvest clock (`weeksToHarvest`) and only
 * between strains of the same seed type, because an autoflower's cycle and a
 * photoperiod's flowering time are not the same measurement.
 *
 * Only meaningful differences are emitted — a row of "Similar" noise is worse
 * than no labels. Positives are listed before negatives.
 */
export function getRowHighlights({
  traits,
  criteria,
  referenceTraits,
  ease,
  referenceEase,
  speed,
  referenceSpeed,
  grow,
  referenceGrow,
}: RowHighlightInput): FinderHighlight[] {
  const positives: FinderHighlight[] = [];
  const negatives: FinderHighlight[] = [];
  const seen = new Set<string>();

  const push = (label: string, tone: 'positive' | 'negative') => {
    if (seen.has(label)) return;
    seen.add(label);
    (tone === 'positive' ? positives : negatives).push({ label, tone });
  };

  const effectShares = getEffectShares(traits);
  const refEffectShares = referenceTraits
    ? getEffectShares(referenceTraits)
    : null;

  for (const criterion of criteria) {
    if (criterion.type === 'flavor') {
      for (const flavor of criterion.values) {
        const name = titleCase(flavor);
        const candPct = flavorExactPercent(traits, flavor);

        if (referenceTraits) {
          const refPct = flavorExactPercent(referenceTraits, flavor);
          const diff = candPct - refPct;
          if (diff >= 4 || (candPct >= 8 && refPct === 0)) {
            push(`More ${name}`, 'positive');
          } else if (diff <= -4 || (candPct === 0 && refPct > 0)) {
            push(`Less ${name}`, 'negative');
          }
          continue;
        }

        if (candPct >= 14) push(`Strong ${name}`, 'positive');
        else if (candPct >= 6) push(`${name} notes`, 'positive');
        else if (candPct === 0) push(`No ${name}`, 'negative');
      }
    }

    if (criterion.type === 'effects') {
      for (const effect of criterion.values) {
        const name = titleCase(effect);
        const candPct = effectShares[effect]?.exactPercent ?? 0;

        if (refEffectShares) {
          const refPct = refEffectShares[effect]?.exactPercent ?? 0;
          const diff = candPct - refPct;
          if (diff >= 3.5 || (candPct >= 8 && refPct === 0)) {
            push(`More ${name}`, 'positive');
          } else if (diff <= -3.5 || (candPct === 0 && refPct > 0)) {
            push(`Less ${name}`, 'negative');
          }
          continue;
        }

        if (candPct >= 14) push(`Strong ${name}`, 'positive');
        else if (candPct <= 3) push(`Low ${name}`, 'negative');
      }
    }

    if (criterion.type === 'ease' && ease) {
      // Thresholds from the mockup: 7 points of easy share is a felt
      // difference, and 70% is the point where "easy" is the honest label.
      if (referenceEase) {
        const diff = ease.easy - referenceEase.easy;
        if (diff >= 7) push('Easier to grow', 'positive');
        else if (diff <= -7) push('Harder to grow', 'negative');
      } else if (ease.easy >= 70) {
        push('Easy to grow', 'positive');
      } else if (ease.easy < 45) {
        push('More demanding', 'negative');
      }
    }

    if (criterion.type === 'duration' && speed) {
      const nativeWeeks = speed.durationWeeks;
      if (nativeWeeks === null) continue;

      if (referenceSpeed) {
        // Only a same-type reference gives a comparable number: both use the
        // same metric, so the raw weeks compare directly.
        if (speed.seedType !== referenceSpeed.seedType) continue;
        const referenceWeeks = referenceSpeed.durationWeeks;
        if (referenceWeeks === null) continue;

        if (referenceWeeks - nativeWeeks >= 0.7) push('Faster harvest', 'positive');
        else if (nativeWeeks - referenceWeeks >= 0.7) {
          push('Longer cycle', 'negative');
        }
        continue;
      }

      // With one seed type in play, "fast" means fast for that type: a
      // photoperiod is judged on its flowering time, the number its grower
      // actually plans around. Across both types, the shared harvest clock is
      // the only fair comparison, so the thresholds move with it.
      const singleType = seedTypeFilter(criteria);
      const weeks =
        singleType === null
          ? weeksToHarvest(speed.seedType, nativeWeeks)
          : nativeWeeks;
      if (weeks === null) continue;

      const fastCut = singleType === 'Photoperiod' ? 7.8 : 9.5;
      const slowCut = singleType === 'Photoperiod' ? 10.5 : 12;

      if (weeks <= fastCut) push('Fast harvest', 'positive');
      else if (weeks >= slowCut) push('Longer cycle', 'negative');
    }

    if (criterion.type === 'yield' && grow) {
      const grams = grow.yieldGPlant;
      if (grams === null) continue;

      if (referenceGrow) {
        // Raw grams compare across seed types in the same direction, but not on
        // the same scale: the gap between the types is a systematic difference,
        // so the same parity factor that levels ranking is applied here too.
        // Without it, every photoperiod looks like a yield upgrade over an
        // autoflower and the label carries no information.
        const referenceGrams = referenceGrow.yieldGPlant;
        if (referenceGrams === null) continue;

        const candidateLevel = levelYieldGPlant(grow.seedType, grams);
        const referenceLevel = levelYieldGPlant(
          referenceGrow.seedType,
          referenceGrams
        );
        if (candidateLevel === null || referenceLevel === null) continue;

        const ratio = referenceLevel > 0 ? candidateLevel / referenceLevel : 1;
        if (ratio >= 1.12) push('Higher yield', 'positive');
        else if (ratio <= 0.88) push('Lower yield', 'negative');
        continue;
      }

      // No reference: compare against the strain's own type's typical. A single
      // raw-gram cut would call every photoperiod high-yield and no autoflower;
      // a single levelled cut (the parity scale still leaves types 2x apart)
      // would do nearly the same. These ratios select roughly a sixth of the
      // catalog at each end, evenly split across types.
      const ratio = yieldTypeRatio(grow.seedType, grams);
      if (ratio === null) continue;
      if (ratio >= 1.25) push('High yield', 'positive');
      else if (ratio <= 0.75) push('Modest yield', 'negative');
    }

    if (criterion.type === 'height' && grow) {
      const cm = grow.heightCm;
      if (cm === null) continue;

      if (referenceGrow) {
        const referenceCm = referenceGrow.heightCm;
        if (referenceCm === null) continue;

        // Height is compared on the levelled scale for the same reason as
        // yield: a compact autoflower and a typical photoperiod are not the
        // same measurement of "compact", and the label should say which is
        // genuinely shorter for its type.
        const candidateLevel = levelHeightCm(grow.seedType, cm);
        const referenceLevel = levelHeightCm(referenceGrow.seedType, referenceCm);
        if (candidateLevel === null || referenceLevel === null) continue;

        if (referenceLevel - candidateLevel >= 10) {
          push('More compact', 'positive');
        } else if (candidateLevel - referenceLevel >= 10) {
          push('Taller plant', 'negative');
        }
        continue;
      }

      // No reference: "compact" is relative to the strain's own type, for the
      // same reason yield is. 80 cm is compact for an autoflower but ordinary
      // for a photoperiod; 125 cm is tall for either.
      const ratio = heightTypeRatio(grow.seedType, cm);
      if (ratio === null) continue;
      if (ratio <= 0.85) push('Compact height', 'positive');
      else if (ratio >= 1.2) push('Tall plant', 'negative');
    }
  }

  return [...positives, ...negatives];
}
