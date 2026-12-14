/**
 * Finder vocabulary.
 *
 * Plain data and parsing with no I/O and no `server-only` import, so both the
 * server (ranking) and the client (form) can use the exact same definitions.
 * If these drifted apart, the form could offer values the scorer rejects.
 */

import type { Criterion, TraitType } from './scoring';

export interface FinderOption {
  value: string;
  label: string;
}

export interface FinderSpec {
  label: string;
  question: string;
  multi: boolean;
  values: FinderOption[];
}

const titleCase = (value: string) => value[0].toUpperCase() + value.slice(1);

export const FINDER_OPTIONS: Record<TraitType, FinderSpec> = {
  flavor: {
    label: 'Flavor',
    question: 'Which flavor notes matter most?',
    multi: true,
    values: [
      'berries', 'caramel', 'cheese', 'chocolate', 'citrus', 'cream', 'diesel',
      'earthy', 'flowery', 'fruity', 'herbs', 'mint', 'nutty', 'pine',
      'pungent', 'sour', 'sweet', 'tropical', 'woody',
    ].map((value) => ({ value, label: titleCase(value) })),
  },
  effects: {
    label: 'Effects',
    question: 'What kind of effects are you after?',
    multi: true,
    values: [
      'energetic', 'uplifted', 'creative', 'hungry', 'sleepy', 'relaxed',
      'happy', 'euphoric', 'giggly', 'talkative',
    ].map((value) => ({ value, label: titleCase(value) })),
  },
  ease: {
    label: 'Easy to grow',
    question: 'Prefer forgiving plants?',
    multi: false,
    values: [{ value: 'any', label: 'Easy to grow' }],
  },
  duration: {
    label: 'Fast growing',
    question: 'How long can you wait?',
    multi: false,
    values: [
      { value: 'express', label: 'Express (under 9 weeks)' },
      { value: 'fast', label: 'Fast (9–10 weeks)' },
      { value: 'standard', label: 'Standard (10–12 weeks)' },
    ],
  },
  yield: {
    label: 'High yield',
    question: 'Where will you grow?',
    multi: false,
    values: [
      { value: 'indoor', label: 'Indoor (g/m²)' },
      { value: 'outdoor', label: 'Outdoor (g/plant)' },
      { value: 'either', label: 'Either' },
    ],
  },
  height: {
    label: 'Compact height',
    question: 'How much vertical space do you have?',
    multi: false,
    values: [
      { value: 'micro', label: 'Stealth / micro (under 80 cm)' },
      { value: 'tent', label: 'Standard tent (80–120 cm)' },
      { value: 'open', label: 'Open / outdoor' },
    ],
  },
  autoflower: {
    label: 'Autoflower',
    question: 'Autoflower only?',
    multi: false,
    values: [{ value: 'any', label: 'Autoflower' }],
  },
  'low-odor': {
    label: 'Low odor',
    question: 'Need discretion?',
    multi: false,
    values: [{ value: 'any', label: 'Low odor' }],
  },
};

const VALID_TRAITS = new Set<string>(Object.keys(FINDER_OPTIONS));

/**
 * Parses criteria from URL search params.
 *
 * Unknown traits and unknown values are dropped rather than rejected: a stale
 * or hand-edited link should still return useful results, not an error.
 */
export function parseCriteria(
  params: Record<string, string | string[] | undefined>
): Criterion[] {
  const criteria: Criterion[] = [];

  for (const [key, raw] of Object.entries(params)) {
    if (!VALID_TRAITS.has(key)) continue;

    const type = key as TraitType;
    const spec = FINDER_OPTIONS[type];
    const allowed = new Set(spec.values.map((option) => option.value));

    const incoming = (Array.isArray(raw) ? raw : [raw ?? ''])
      .flatMap((value) => value.split(','))
      .map((value) => value.trim())
      .filter(Boolean);

    const values = spec.multi
      ? [...new Set(incoming.filter((value) => allowed.has(value)))]
      : incoming.filter((value) => allowed.has(value)).slice(0, 1);

    if (values.length > 0) criteria.push({ type, values });
  }

  return criteria;
}

/** Serializes a draft selection into a query string. */
export function buildFinderQuery(
  draft: Record<string, string[] | undefined>
): string {
  const params = new URLSearchParams();

  for (const [type, values] of Object.entries(draft)) {
    if (!VALID_TRAITS.has(type)) continue;
    const cleaned = (values ?? []).filter(Boolean);
    if (cleaned.length > 0) params.set(type, cleaned.join(','));
  }

  return params.toString();
}
