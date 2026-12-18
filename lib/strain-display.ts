/**
 * Pure display helpers for the strain profile.
 *
 * Kept out of the page component so the wording rules are easy to test and
 * reused anywhere a strain is summarised.
 */

export type BalanceLabel =
  | 'Indica-dominant'
  | 'Sativa-dominant'
  | 'Balanced hybrid';

/**
 * Plain-language sativa/indica label for the strain header.
 *
 * The header deliberately carries no percentages. A reported ratio in the
 * balanced band (including 45/55 and 50/50) reads as a balanced hybrid; beyond
 * it the dominant side wins.
 */
export function getBalanceLabel(input: {
  sativaRatio: number | null;
}): BalanceLabel | null {
  const ratio = input.sativaRatio;
  if (ratio === null || !Number.isFinite(ratio)) return null;
  if (ratio >= 45 && ratio <= 55) return 'Balanced hybrid';
  if (ratio > 55) return 'Sativa-dominant';
  return 'Indica-dominant';
}

const REVIEW_COUNT_TIERS = [500, 100, 50, 20, 10, 5] as const;

/**
 * Headline review tier: floors to the catalog's marketing bands rather than
 * showing a raw count that shifts with every moderation decision.
 */
export function formatReviewCountLabel(count: number): string | null {
  if (!Number.isFinite(count) || count <= 0) return null;
  const tier = REVIEW_COUNT_TIERS.find((threshold) => count >= threshold);
  if (tier) return `${tier}+ reviews`;
  return `${Math.floor(count)} ${count === 1 ? 'review' : 'reviews'}`;
}

export type OdorSummaryLabel = 'Mild' | 'Average' | 'Strong';

/** Catalog odor level in the profile's three-word grow-room scale. */
export function getOdorSummary(
  odorLevel: string | null
): { label: OdorSummaryLabel; textClass: string } | null {
  if (!odorLevel) return null;
  switch (odorLevel.trim().toLowerCase()) {
    case 'low':
      return { label: 'Mild', textClass: 'text-teal-300' };
    case 'medium':
      return { label: 'Average', textClass: 'text-amber-300' };
    case 'high':
      return { label: 'Strong', textClass: 'text-rose-300' };
    default:
      return null;
  }
}

/** Short date for reviews and media, stable across server/client renders. */
export function formatDisplayDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

/** Grow-stage enum from `opinion_media` as a readable label. */
export function formatMediaStage(stage: string | null): string | null {
  if (!stage) return null;
  const key = stage.trim().toLowerCase();
  const labels: Record<string, string> = {
    seedling: 'Seedling',
    veg: 'Vegetative',
    flower: 'Flower',
    harvest: 'Harvest',
    cured: 'Cured',
    other: 'Other',
  };
  return labels[key] ?? stage;
}

/** Compact duration label for video clips, e.g. "0:24". */
export function formatDurationLabel(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return null;
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const remainder = total % 60;
  return `${minutes}:${String(remainder).padStart(2, '0')}`;
}

export function formatMeasure(value: number | null, suffix: string): string {
  if (value === null) return '—';
  const rounded = Math.round(value * 10) / 10;
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return `${text}${suffix}`;
}
