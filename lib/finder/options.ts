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
  /** Optional swatch color, used where the value has a natural hue. */
  color?: string;
}

export interface FinderSpec {
  label: string;
  question: string;
  /**
   * Question used once the run has a reference strain. The same answer then
   * reads as an opinion about that strain rather than a filter for strangers,
   * so the wording has to change with it. `{name}` is replaced with the strain's
   * name.
   */
  referenceQuestion?: string;
  multi: boolean;
  values: FinderOption[];
  /**
   * A continuous slider instead of a discrete list. The value is still stored
   * as a string in `values[0]` so it flows through the same URL and event
   * plumbing; `values` only seeds the default.
   */
  range?: { min: number; max: number; step: number };
  /**
   * The pill asks a follow-up even though it has a single value.
   *
   * `seed-type` is the shared question for the traits whose numbers mean
   * different things per seed type: fast growing, high yield and compact
   * height. The answer decides which types the matches include, and a seed-type
   * criterion is committed alongside it so the exclusion is visible.
   */
  followUp?: 'seed-type';
  /** Superseded URL values, accepted and mapped to a current one. */
  aliases?: Record<string, string>;
}

const titleCase = (value: string) => value[0].toUpperCase() + value.slice(1);

/**
 * Swatch colors, carried over from the mockup's palette so a flavor reads the
 * same in the picker, the flight animation, and the comparison charts.
 */
export const FLAVOR_SWATCHES: Record<string, string> = {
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

/**
 * Effect colors, paired with the effect icons. Kept separate from flavor hues
 * so an effect pill can read its color from the same option list as a flavor.
 */
export const EFFECT_SWATCHES: Record<string, string> = {
  energetic: '#F1DA9A',
  creative: '#89E2C4',
  social: '#A3D4DC',
  euphoric: '#D7D987',
  tingly: '#7BE2BD',
  mellow: '#A0C3E8',
  'couch-lock': '#8C9ED9',
  sleepy: '#4E5276',
  hungry: '#B1CCE9',
  giggly: '#88D6CC',
};

export const FINDER_OPTIONS: Record<TraitType, FinderSpec> = {
  flavor: {
    label: 'Flavor',
    question: 'Which flavor notes matter most?',
    multi: true,
    // Ordered by how familiar and appealing the note is, not alphabetically:
    // the first row should read like a menu, not an index.
    values: [
      'fruity', 'citrus', 'berries', 'earthy',
      'pine', 'skunk', 'sour', 'fuel', 'sweet',
      'candy', 'chocolate', 'woody', 'nutty', 'cheese',
      'buttery', 'floral', 'herbs', 'mint',
    ].map((value) => ({
      value,
      label: titleCase(value),
      color: FLAVOR_SWATCHES[value],
    })),
    // Old label values kept for bookmarked/shared finder links.
    aliases: { diesel: 'fuel', flowery: 'floral', pungent: 'skunk', cream: 'buttery', caramel: 'candy' },
  },
  effects: {
    label: 'Effects',
    question: 'What kind of effects are you after?',
    referenceQuestion: 'What effects did {name} give you?',
    multi: true,
    values: [
      'energetic', 'creative', 'social', 'euphoric', 'tingly',
      'mellow', 'couch-lock', 'sleepy', 'hungry', 'giggly',
    ].map((value) => ({
      value,
      label: titleCase(value),
      color: EFFECT_SWATCHES[value],
    })),
  },
  // Sits directly after Effects: the two answer the same half of the question
  // ("what does it do"), one by effect and one by where it lands on the
  // sativa–indica spectrum.
  balance: {
    label: 'Effects balance',
    question: 'What effects balance do you prefer?',
    referenceQuestion: 'What did the effects balance of {name} feel like to you?',
    // A single 0..100 value, stored as one string so it flows through the same
    // URL and scoring plumbing as the other traits.
    multi: false,
    values: [{ value: '50', label: 'Balanced' }],
    range: { min: 0, max: 100, step: 5 },
  },
  ease: {
    // No follow-up: the pill is itself the whole answer ("easier is better"),
    // so it commits on click and never opens a panel.
    label: 'Easy to grow',
    question: 'Prefer forgiving plants?',
    multi: false,
    values: [{ value: 'any', label: 'Easy to grow' }],
  },
  duration: {
    label: 'Fast growing',
    question:
      'Autoflowers are generally faster than photoperiod plants. What should the matches show?',
    // The question depends on the reference strain's type; `questionFor` swaps
    // in the matching variant. Either way the follow-up is about which seed
    // types to include, not about a pace target: "fast" already means faster.
    multi: false,
    values: [{ value: 'any', label: 'Fast growing' }],
    followUp: 'seed-type',
    // The old express/fast/standard values asked "how long can you wait?".
    // A shared "faster is better" makes the two clocks comparable; links made
    // before the change still carry the criterion.
    aliases: { express: 'any', fast: 'any', standard: 'any' },
  },
  yield: {
    label: 'High yield',
    question:
      'Photoperiod plants generally yield more than autoflowers. What should the matches show?',
    // Yield is measured in g/plant for every strain, indoor or outdoor, so
    // there is no "where will you grow?" follow-up: the seed type is the only
    // thing that changes what the numbers mean.
    multi: false,
    values: [{ value: 'any', label: 'High yield' }],
    followUp: 'seed-type',
    // The old indoor/outdoor/either values asked where the plant grows rather
    // than which types to include. Links made before the change still carry the
    // criterion; they now mean "show both types".
    aliases: { indoor: 'any', outdoor: 'any', either: 'any' },
  },
  height: {
    label: 'Compact height',
    question:
      'Autoflowers generally stay more compact than photoperiod plants. What should the matches show?',
    multi: false,
    values: [{ value: 'any', label: 'Compact height' }],
    followUp: 'seed-type',
    // The old micro/tent/open values described a grow space. Links made before
    // the change still carry the criterion; they now mean "show both types".
    aliases: { micro: 'any', tent: 'any', open: 'any' },
  },
  autoflower: {
    label: 'Autoflower',
    question: 'Autoflower only?',
    multi: false,
    values: [{ value: 'any', label: 'Autoflower' }],
  },
  // The counterpart to Autoflower. The two are mutually exclusive filters: a
  // strain is one or the other, so selecting a type clears the other.
  photoperiod: {
    label: 'Photoperiod',
    question: 'Photoperiod only?',
    multi: false,
    values: [{ value: 'any', label: 'Photoperiod' }],
  },
  'low-odor': {
    label: 'Low odor',
    question: 'Need discretion?',
    multi: false,
    values: [{ value: 'any', label: 'Low odor' }],
  },
};

const VALID_TRAITS = new Set<string>(Object.keys(FINDER_OPTIONS));

/** Traits in the order the finder offers them as pills. */
export const TRAIT_ORDER = Object.keys(FINDER_OPTIONS) as TraitType[];

/** Which seed types a Fast growing / High yield / Compact height run includes. */
export type DurationScope = 'autoflower' | 'photoperiod' | 'both';

export interface DurationScopeChoice {
  value: DurationScope;
  label: string;
}

export interface ReferenceSeedInfo {
  name: string;
  seedType: string | null;
}

/**
 * The traits whose numbers are not comparable across seed types.
 *
 * Each stores one value ("this trait matters") and asks the same seed-type
 * follow-up, because the quantity it ranks differs by type: speed, yield and
 * height all have a typical that is not shared.
 */
export const SEED_TYPE_TRAITS = ['duration', 'yield', 'height'] as const;
export type SeedTypeTrait = (typeof SEED_TYPE_TRAITS)[number];

export function isSeedTypeTrait(type: string): type is SeedTypeTrait {
  return (SEED_TYPE_TRAITS as readonly string[]).includes(type);
}

/**
 * How each trait's quantity differs by seed type, in the user's terms.
 *
 * `lead` is the standalone sentence (no reference); `auto` and `photo` complete
 * "…those generally ___" when a reference names the other type.
 */
const SEED_TYPE_DIFFERENCE: Record<
  SeedTypeTrait,
  { lead: string; auto: string; photo: string }
> = {
  duration: {
    lead: 'Autoflowers are generally faster than photoperiod plants.',
    auto: 'are faster than photoperiod plants',
    photo: 'are slower than autoflowers',
  },
  yield: {
    lead: 'Photoperiod plants generally yield more than autoflowers.',
    auto: 'yield less than photoperiod plants',
    photo: 'yield more than autoflowers',
  },
  height: {
    lead: 'Autoflowers generally stay more compact than photoperiod plants.',
    auto: 'stay more compact than photoperiod plants',
    photo: 'grow taller than autoflowers',
  },
};

/**
 * The Fast growing / High yield / Compact height follow-up question.
 *
 * All three traits differ systematically by seed type, so each one opens the
 * same question: which types should the matches include? The trait only changes
 * the stated difference, and the reference strain's own type sets the framing:
 * naming an autoflower makes "include photoperiods?" the real question, because
 * the trait's typical type is already on the table. With no reference, both
 * directions are open.
 */
export function seedTypeQuestion(
  type: SeedTypeTrait,
  reference?: ReferenceSeedInfo | null
): string {
  const difference = SEED_TYPE_DIFFERENCE[type];

  if (reference?.seedType === 'Autoflower') {
    return `${reference.name} is an autoflower, and those generally ${difference.auto}. Include photoperiods in the results?`;
  }
  if (reference?.seedType === 'Photoperiod') {
    return `${reference.name} is a photoperiod plant, and those generally ${difference.photo}. Include autoflowers in the results?`;
  }
  return `${difference.lead} What should the matches show?`;
}

/**
 * The choices offered by a seed-type follow-up.
 *
 * Two choices when the reference already pins the type — "include the other
 * one?" is a yes/no — and all three when nothing implies an answer. The labels
 * stay stable on purpose: they double as the values, and the summary row has to
 * read clearly after the reference is gone.
 */
export function seedTypeScopeChoices(
  reference?: ReferenceSeedInfo | null
): DurationScopeChoice[] {
  if (reference?.seedType === 'Autoflower') {
    return [
      { value: 'both', label: 'Include photoperiods' },
      { value: 'autoflower', label: 'Autoflowers only' },
    ];
  }
  if (reference?.seedType === 'Photoperiod') {
    return [
      { value: 'both', label: 'Include autoflowers' },
      { value: 'photoperiod', label: 'Photoperiods only' },
    ];
  }
  return [
    { value: 'autoflower', label: 'Autoflowers only' },
    { value: 'photoperiod', label: 'Photoperiods only' },
    { value: 'both', label: 'Both' },
  ];
}

/**
 * The question a trait asks in this run.
 *
 * With a reference strain the same answer is an opinion about a known strain,
 * not a filter for strangers, so traits that can tell the difference supply a
 * `referenceQuestion`. "What effects balance do you prefer?" is a strange thing
 * to ask someone who just named a strain they smoked.
 */
export function questionFor(
  type: TraitType,
  reference?: ReferenceSeedInfo | null
): string {
  if (isSeedTypeTrait(type)) return seedTypeQuestion(type, reference);

  const spec = FINDER_OPTIONS[type];
  if (reference && spec.referenceQuestion) {
    return spec.referenceQuestion.replace('{name}', reference.name);
  }
  return spec.question;
}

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

    const incoming = (Array.isArray(raw) ? raw : [raw ?? ''])
      .flatMap((value) => value.split(','))
      .map((value) => value.trim())
      .filter(Boolean);

    // Range traits accept any in-range number, not the seeded label value.
    if (spec.range) {
      const parsed = Number(incoming[0]);
      if (Number.isFinite(parsed)) {
        const clamped = Math.min(
          spec.range.max,
          Math.max(spec.range.min, Math.round(parsed))
        );
        criteria.push({ type, values: [String(clamped)] });
      }
      continue;
    }

    const allowed = new Set(spec.values.map((option) => option.value));
    const normalised = incoming.map((value) => spec.aliases?.[value] ?? value);

    const values = spec.multi
      ? [...new Set(normalised.filter((value) => allowed.has(value)))]
      : normalised.filter((value) => allowed.has(value)).slice(0, 1);

    if (values.length > 0) criteria.push({ type, values });
  }

  // Autoflower and Photoperiod are exclusive filters. Both present is not a
  // contradiction the user meant: together they describe "either type", which
  // is the same as no type restriction, so drop the pair.
  const hasAuto = criteria.some((criterion) => criterion.type === 'autoflower');
  const hasPhoto = criteria.some(
    (criterion) => criterion.type === 'photoperiod'
  );
  if (hasAuto && hasPhoto) {
    return criteria.filter(
      (criterion) =>
        criterion.type !== 'autoflower' && criterion.type !== 'photoperiod'
    );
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
