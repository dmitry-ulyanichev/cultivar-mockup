/**
 * Growth-speed math — pure functions, no I/O.
 *
 * The catalog measures two different clocks:
 *
 *   - Autoflower `duration_weeks` is seed-to-harvest: the plant flowers on its
 *     own schedule, so the number covers the whole life cycle.
 *   - Photoperiod `duration_weeks` is flowering time only: the grower decides
 *     when to flip the light cycle, so the vegetive period is not in the data.
 *
 * Sorting those two numbers against each other would be comparing apples with
 * oranges: an 8-week photoperiod is not faster than a 9-week autoflower, because
 * the photoperiod also needs weeks of vegetive growth before it can flower.
 * Everything that compares speed across seed types therefore goes through
 * `weeksToHarvest`, which puts both on a seed-to-harvest clock by adding the
 * minimum vegetive period a photoperiod needs.
 *
 * Charts keep the catalog's own metric and label it, because "8 weeks of
 * flowering" is the number a photoperiod grower actually plans with.
 */

/**
 * Minimum vegetive weeks assumed for a photoperiod.
 *
 * A floor, not a measurement: the catalog does not record vegetive time, and no
 * photoperiod can be flipped to flower the day it germinates. Four weeks is the
 * shortest realistic veg reported by growers, so the conversion is deliberately
 * conservative — it understates the photoperiod's total rather than overstating
 * it, which keeps autoflowers from winning on a made-up handicap.
 */
export const PHOTOPERIOD_VEG_WEEKS = 4;
/** Published metric for a seed type, used for chart labels and copy. */
export function durationMeasure(seedType: string | null): string {
  if (seedType === 'Autoflower') return 'Seed-to-harvest';
  if (seedType === 'Photoperiod') return 'Flowering';
  return 'Duration';
}

/**
 * Weeks from seed to harvest, so both seed types share one clock.
 *
 * Returns null when the catalog has no duration, or when the seed type is
 * unknown: without knowing which metric `duration_weeks` holds, adding a veg
 * period could be exactly wrong.
 */
export function weeksToHarvest(
  seedType: string | null,
  durationWeeks: number | null
): number | null {
  if (durationWeeks === null) return null;
  if (seedType === 'Autoflower') return durationWeeks;
  if (seedType === 'Photoperiod') return durationWeeks + PHOTOPERIOD_VEG_WEEKS;
  return null;
}

/**
 * The seed type a run restricts to, from its criteria.
 *
 * `null` means both types are allowed. Two type criteria at once is a
 * contradiction (the intersection is empty), so it is read as the union the
 * user actually described: "autoflower or photoperiod", i.e. no restriction.
 */
export function seedTypeFilter(criteria: {
  type: string;
}[]): 'Autoflower' | 'Photoperiod' | null {
  const auto = criteria.some((criterion) => criterion.type === 'autoflower');
  const photo = criteria.some((criterion) => criterion.type === 'photoperiod');
  if (auto === photo) return null;
  return auto ? 'Autoflower' : 'Photoperiod';
}

/**
 * Whether a candidate's harvest time can be compared with the reference's.
 *
 * Only same-type strains share a clock we can trust: if the run names an
 * autoflower but shows photoperiods, the two "week" numbers mean different
 * things, so the speed preference must not rank the field against the reference.
 * The explicit criteria still do.
 */
export function canCompareSpeed(
  referenceSeedType: string | null,
  filter: 'Autoflower' | 'Photoperiod' | null
): boolean {
  if (!referenceSeedType) return true;
  if (!filter) return true;
  return filter === referenceSeedType;
}

/**
 * The seed-type restriction in words, for the summary row.
 *
 * The Fast growing criterion stores only "faster is better"; the seed types it
 * settled on live in their own criteria, so this reads them back rather than
 * duplicating the answer.
 */
export function durationScopeLabel(criteria: { type: string }[]): string {
  const filter = seedTypeFilter(criteria);
  if (filter === 'Autoflower') return 'Autoflowers only';
  if (filter === 'Photoperiod') return 'Photoperiods only';
  return 'Both types';
}

/**
 * A clean, padded weeks axis for the duration chart.
 *
 * Ticks land on whole weeks so the numbers under the axis read as calendar
 * weeks, not as arbitrary fractions of the data range.
 */
export function getWeeksScale(values: Array<number | null>): {
  min: number;
  max: number;
  ticks: number[];
} {
  const clean = values.filter(
    (value): value is number => value !== null && Number.isFinite(value)
  );

  const lo = clean.length > 0 ? Math.min(...clean) : 6;
  const hi = clean.length > 0 ? Math.max(...clean) : 14;

  const paddedSpan = hi - lo + 2;
  const step = paddedSpan > 8 ? 3 : paddedSpan > 4 ? 2 : 1;

  const min = Math.max(0, Math.floor((lo - 1) / step) * step);
  const max = Math.ceil((hi + 1) / step) * step;

  const ticks: number[] = [];
  for (let tick = min; tick <= max; tick += step) ticks.push(tick);

  return { min, max, ticks };
}

/** Speed on the shared clock: 1 at the fastest plausible cycle, ~0 at the slowest. */
export function durationScore(totalWeeks: number): number {
  const FASTEST_WEEKS = 8;
  const SLOWEST_WEEKS = 16;
  const score = (SLOWEST_WEEKS - totalWeeks) / (SLOWEST_WEEKS - FASTEST_WEEKS);
  return Math.min(1, Math.max(0.1, score));
}
