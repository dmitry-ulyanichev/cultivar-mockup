/**
 * Seed-type vocabulary — pure functions, no I/O.
 *
 * A strain is one of two catalog types, and the finder treats that type as a
 * hard, exclusive filter rather than a score (see `docs/decisions.md` §5.3).
 * The traits whose numbers mean different things per type — fast growing, high
 * yield, compact height — also write the filter from their own follow-up, so
 * the vocabulary lives here rather than inside any one trait's module.
 */

/** The two catalog seed types. */
export type SeedType = 'Autoflower' | 'Photoperiod';

export function isSeedType(value: string | null): value is SeedType {
  return value === 'Autoflower' || value === 'Photoperiod';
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
}[]): SeedType | null {
  const auto = criteria.some((criterion) => criterion.type === 'autoflower');
  const photo = criteria.some((criterion) => criterion.type === 'photoperiod');
  if (auto === photo) return null;
  return auto ? 'Autoflower' : 'Photoperiod';
}

/**
 * The seed-type restriction in words, for the summary row.
 *
 * The three type-sensitive traits store only "this trait matters"; the types
 * they settled on live in their own criteria, so this reads them back rather
 * than duplicating the answer.
 */
export function seedTypeScopeLabel(criteria: { type: string }[]): string {
  const filter = seedTypeFilter(criteria);
  if (filter === 'Autoflower') return 'Autoflowers only';
  if (filter === 'Photoperiod') return 'Photoperiods only';
  return 'Both types';
}
