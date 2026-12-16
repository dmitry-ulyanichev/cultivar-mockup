/**
 * Finder criteria → affinity vocabulary — pure functions, no I/O.
 *
 * The finder asks in its own words ("Low odor", "Fast growing"); the catalog
 * stores canonical keys (`flavor:mint`, `effect:sleepy`) and, for the grow-side
 * questions, nothing at all — those are scalar columns on `strains`. So a
 * selection can feed two different projections:
 *
 *   - individual flavors and effects → `profile_trait_affinities` (leaf traits)
 *   - every criterion → `profile_category_priority` (the coarse "what does this
 *     person care about" signal, where grower-vs-smoker lives)
 *
 * Keeping the mapping here, tested, makes it obvious when the finder gains a
 * question that has nowhere to land.
 */

/**
 * Finder criterion type → affinity category.
 *
 * The grow-side questions all collapse into one category on purpose: a user who
 * filters on height is telling us they grow, and the per-trait detail is already
 * in the criterion itself.
 */
const CATEGORY_BY_CRITERION: Record<string, string> = {
  flavor: 'flavor',
  effects: 'effects',
  ease: 'grow',
  duration: 'grow',
  yield: 'grow',
  height: 'grow',
  autoflower: 'grow',
  photoperiod: 'grow',
  'low-odor': 'grow',
};

/**
 * Canonical trait keys for a criterion's selected values.
 *
 * Only `flavor` and `effects` have a catalog trait family, and the finder's
 * value lists match the catalog's keys exactly (verified against
 * `strain_traits`). Everything else returns an empty list rather than inventing
 * keys like `grow:compact` that no strain carries.
 *
 * Note the finder says `effects` while the catalog family is `effect`.
 */
export function traitKeysFor(criterionType: string, values: string[]): string[] {
  if (criterionType === 'flavor') {
    return values.map((value) => `flavor:${value}`);
  }

  if (criterionType === 'effects') {
    return values.map((value) => `effect:${value}`);
  }

  return [];
}

/** Affinity category for a criterion, or null if it maps to none. */
export function categoryFor(criterionType: string): string | null {
  return CATEGORY_BY_CRITERION[criterionType] ?? null;
}

/**
 * Trait keys present in `next` but not `previous`, and vice versa.
 *
 * Changing a multi-select (`['mint']` → `['mint','pine']`) is two signals: pine
 * was asked for, and nothing else changed. Treating the whole criterion as one
 * add/remove would count mint twice.
 */
export function valueDelta(
  previous: string[],
  next: string[]
): { added: string[]; removed: string[] } {
  const before = new Set(previous);
  const after = new Set(next);

  return {
    added: next.filter((value) => !before.has(value)),
    removed: previous.filter((value) => !after.has(value)),
  };
}
