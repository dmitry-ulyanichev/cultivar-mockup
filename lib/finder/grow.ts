/**
 * Grow-metric math for yield and height — pure functions, no I/O.
 *
 * Both traits differ systematically by seed type, the same way speed does:
 *
 *   - Photoperiods yield far more per plant (median ~950 g vs ~135 g) because
 *     the grower decides when to flower, so the plant can get big first.
 *   - Autoflowers stay more compact (median ~92 cm vs ~110 cm) because their
 *     life cycle is fixed from seed.
 *
 * Ranking raw numbers against each other would make "High yield" a photoperiod
 * list and "Compact height" an autoflower list, every time. The answer here is
 * a parity factor rather than a hard filter: each type's number is rescaled
 * toward the other type's typical by `SEED_TYPE_PARITY`, so an outstanding
 * autoflower can compete with a photoperiod — without pretending the two types
 * are interchangeable.
 *
 * The factor is partial on purpose (see `SEED_TYPE_PARITY`). Fully levelling the
 * two types would claim that grams from an autoflower and grams from a
 * photoperiod are the same thing, which they are not: a 1650 g photoperiod is
 * still the biggest plant in the catalog. Photoperiods keep winning mixed yield
 * rankings; they just stop winning by default.
 *
 * Charts keep the catalog's own numbers and label them. Only the ranking —
 * where a cross-type comparison is unavoidable — uses the levelled value.
 */

/** The two catalog seed types. */
export type SeedType = 'Autoflower' | 'Photoperiod';

/**
 * Median g/plant per seed type, measured across the 46-strain catalog.
 *
 * These are expectations to retune, not laws. When the catalog grows, recompute
 * them from `strains` rather than adjusting them by feel.
 */
export const YIELD_TYPICAL_G_PLANT: Record<SeedType, number> = {
  Autoflower: 135,
  Photoperiod: 950,
};

/** Median plant height per seed type, measured across the catalog. */
export const HEIGHT_TYPICAL_CM: Record<SeedType, number> = {
  Autoflower: 92,
  Photoperiod: 110,
};

/**
 * How much of the gap between the two types' typical values is corrected, on a
 * multiplicative scale.
 *
 * 0 leaves raw catalog numbers (photoperiods always win yield, autoflowers
 * always win compactness). 1 maps each type's typical onto the other's, which
 * would make type the whole story. 0.6 corrects most of the gap while keeping
 * the catalog's real differences visible: the best autoflower in the catalog
 * ranks level with a mid-field photoperiod, and the biggest photoperiods still
 * lead.
 *
 * One knob for both traits: the correction is about seed type, not about yield
 * or height specifically.
 */
export const SEED_TYPE_PARITY = 0.6;

const isSeedType = (value: string | null): value is SeedType =>
  value === 'Autoflower' || value === 'Photoperiod';

/**
 * Rescales a value from one seed type's scale onto the benchmark type's scale.
 *
 * The benchmark is the type with the higher typical value (photoperiods for
 * yield, autoflowers for height), so the returned number reads as "the value a
 * plant of the benchmark type would need to be equivalent". For height, lower
 * is better, so a photoperiod's centimetres are scaled *down* toward the
 * autoflower norm — a 110 cm photoperiod is treated as about 99 cm.
 *
 * A strain with no seed type cannot be placed on either scale, so it is left
 * as-is rather than guessed. That is rare: every catalog row has a type.
 */
function toBenchmarkScale(
  value: number | null,
  seedType: string | null,
  typical: Record<SeedType, number>,
  benchmark: SeedType
): number | null {
  if (value === null) return null;
  if (!isSeedType(seedType) || seedType === benchmark) return value;

  const gap = typical[benchmark] / typical[seedType];
  return value * Math.pow(gap, SEED_TYPE_PARITY);
}

/**
 * Yield on the photoperiod scale, in levelled g/plant.
 *
 * Used only for ranking and row highlights; the chart shows the catalog number.
 */
export function levelYieldGPlant(
  seedType: string | null,
  gramsPerPlant: number | null
): number | null {
  return toBenchmarkScale(
    gramsPerPlant,
    seedType,
    YIELD_TYPICAL_G_PLANT,
    'Photoperiod'
  );
}

/**
 * Height on the autoflower (compact) scale, in levelled cm.
 *
 * Lower is better for this trait, which is why the benchmark is the shorter
 * type: a photoperiod is not penalised for being tall by its type's standards.
 */
export function levelHeightCm(
  seedType: string | null,
  heightCm: number | null
): number | null {
  return toBenchmarkScale(heightCm, seedType, HEIGHT_TYPICAL_CM, 'Autoflower');
}

/** The multiplier `levelYieldGPlant` applies to this type's grams. */
export function yieldParityFactor(seedType: string | null): number {
  if (!isSeedType(seedType)) return 1;
  return Math.pow(
    YIELD_TYPICAL_G_PLANT.Photoperiod / YIELD_TYPICAL_G_PLANT[seedType],
    SEED_TYPE_PARITY
  );
}

/** The multiplier `levelHeightCm` applies to this type's centimetres. */
export function heightParityFactor(seedType: string | null): number {
  if (!isSeedType(seedType)) return 1;
  return Math.pow(
    HEIGHT_TYPICAL_CM.Autoflower / HEIGHT_TYPICAL_CM[seedType],
    SEED_TYPE_PARITY
  );
}

/**
 * How far a strain's yield sits from its own seed type's typical, as a ratio.
 *
 * Used for standalone yield highlights: a 200 g autoflower and a 1300 g
 * photoperiod are both standouts *for their type*, so a single raw-gram cut
 * would either label every photoperiod high-yield or no autoflower. Returns
 * null when the type or value is unknown.
 */
export function yieldTypeRatio(
  seedType: string | null,
  gramsPerPlant: number | null
): number | null {
  if (gramsPerPlant === null || !isSeedType(seedType)) return null;
  return gramsPerPlant / YIELD_TYPICAL_G_PLANT[seedType];
}

/** How far a strain's height sits from its own seed type's typical, as a ratio. */
export function heightTypeRatio(
  seedType: string | null,
  heightCm: number | null
): number | null {
  if (heightCm === null || !isSeedType(seedType)) return null;
  return heightCm / HEIGHT_TYPICAL_CM[seedType];
}

/** A synthetic spread around a single catalog value. */
export interface MetricSpread {
  points: Array<{ value: number; weight: number }>;
  typicalLow: number;
  typicalHigh: number;
  /** Kernel bandwidth in the metric's own units. */
  bandwidth: number;
}

/** Weighted percentile over discrete points; 0.5 is the median. */
export function weightedPercentile(
  points: Array<{ value: number; weight: number }>,
  fraction: number
): number {
  const sorted = [...points].sort((a, b) => a.value - b.value);
  const total = sorted.reduce((sum, point) => sum + point.weight, 0);
  if (total <= 0) return 0;
  const target = total * fraction;
  let cumulative = 0;
  for (const point of sorted) {
    cumulative += point.weight;
    if (cumulative >= target) return point.value;
  }
  return sorted[sorted.length - 1].value;
}

/**
 * Spread around a catalog value, as a fraction of the value itself.
 *
 * Yield and height vary in proportion to their size — a 1650 g plant varies by
 * hundreds of grams, a 70 g plant by tens — so the spread is relative, not a
 * fixed number of units the way weeks are.
 */
export function proportionalSpread(
  value: number,
  fraction = 0.18
): MetricSpread {
  const offsets = [-1, -0.67, -0.33, 0, 0.33, 0.67, 1];
  const weights = [1, 2, 4, 6, 5, 3, 1];
  const points = offsets.map((offset, index) => ({
    value: Math.max(0, value * (1 + offset * fraction)),
    weight: weights[index],
  }));

  return {
    points,
    typicalLow: weightedPercentile(points, 0.25),
    typicalHigh: weightedPercentile(points, 0.75),
    bandwidth: Math.max(1, (value * fraction) / 2.7),
  };
}

/**
 * A clean, padded axis for a grow metric.
 *
 * Ticks land on round steps (5, 10, 20, 25, 50, 100 …) chosen from the data's
 * span, so the axis reads like a ruler rather than a rescaled viewBox.
 */
export function getMetricScale(
  values: Array<number | null>
): { min: number; max: number; ticks: number[] } {
  const clean = values.filter(
    (value): value is number => value !== null && Number.isFinite(value)
  );

  const lo = clean.length > 0 ? Math.min(...clean) : 0;
  const hi = clean.length > 0 ? Math.max(...clean) : 100;

  // A single value (no reference) must still leave room for the synthetic
  // ridge drawn around it, which spreads by a fraction of the value itself.
  // Using the raw range would collapse the axis to barely 1 unit wide and push
  // the ridge far off-canvas.
  const anchor = Math.max(Math.abs(lo), Math.abs(hi), 1);
  const span = Math.max(hi - lo, anchor * 0.5);
  const paddedMin = Math.max(0, lo - span * 0.15);
  const paddedMax = hi + span * 0.15;
  const paddedSpan = Math.max(1, paddedMax - paddedMin);

  const steps = [5, 10, 20, 25, 50, 100, 150, 200, 250, 500, 1000, 2000];
  const step = steps.find((candidate) => paddedSpan / candidate <= 5.5) ?? 2000;

  const min = Math.max(0, Math.floor(paddedMin / step) * step);
  const max = Math.ceil(paddedMax / step) * step;

  const ticks: number[] = [];
  for (let tick = min; tick <= max; tick += step) ticks.push(tick);
  return { min, max, ticks };
}
