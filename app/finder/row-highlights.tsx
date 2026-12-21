'use client';

import { Fragment } from 'react';
import type { ComponentType, ReactNode } from 'react';
import type { FinderHighlight } from '@/lib/finder/charts';
import { EFFECT_SWATCHES, FLAVOR_SWATCHES } from '@/lib/finder/options';
import {
  DurationViewIcon,
  EaseViewIcon,
  HeightViewIcon,
  YieldViewIcon,
} from './chart-icons';
import { EffectIcon } from './effect-icons';
import { FlavorIcon } from './flavor-icons';

/**
 * Glyphs for the short "how this strain differs" labels on collapsed match
 * rows.
 *
 * Flavor and effect notes use the same 14 px glyphs as the finder pills in a
 * low-contrast neutral grey, with a halo that makes the kind of difference
 * legible at a glance:
 *   - solid pulsing leaf halo: a strong or above-reference presence
 *   - thin static leaf ring: a moderate note ("Citrus notes")
 *   - solid pulsing rose halo: below-reference or low
 *   - weaker grey glyph in a red solid ring with a full diagonal strike:
 *     absent ("No Fuel")
 *
 * Diff labels for the non-note traits (ease, harvest time, yield, height) use
 * their chart-view glyphs with the same halo language.
 */

interface RowHighlightsProps {
  highlights: FinderHighlight[];
}

interface TraitIconProps {
  className?: string;
}

const TRAIT_HIGHLIGHT_ICONS: Record<
  string,
  ComponentType<TraitIconProps>
> = {
  'Easier to grow': EaseViewIcon,
  'Easy to grow': EaseViewIcon,
  'Harder to grow': EaseViewIcon,
  'More demanding': EaseViewIcon,
  'Faster harvest': DurationViewIcon,
  'Fast harvest': DurationViewIcon,
  'Longer cycle': DurationViewIcon,
  'Higher yield': YieldViewIcon,
  'High yield': YieldViewIcon,
  'Lower yield': YieldViewIcon,
  'Modest yield': YieldViewIcon,
  'More compact': HeightViewIcon,
  'Compact height': HeightViewIcon,
  'Taller plant': HeightViewIcon,
  'Tall plant': HeightViewIcon,
};

export type HighlightPresence =
  | 'strong'
  | 'moderate'
  | 'low'
  | 'none'
  | 'neutral';
type Presence = HighlightPresence;
type HighlightGroup = 'effect' | 'flavor' | 'trait';

const GROUP_ORDER: HighlightGroup[] = ['effect', 'flavor', 'trait'];

/** strong → moderate → weaker → none */
const PRESENCE_RANK: Partial<Record<HighlightPresence, number>> = {
  strong: 0,
  moderate: 1,
  low: 2,
  none: 3,
};

function presenceFor(highlight: FinderHighlight): Presence {
  if (highlight.label.startsWith('No ')) return 'none';
  if (highlight.label.endsWith(' notes')) return 'moderate';
  return highlight.tone === 'positive' ? 'strong' : 'low';
}

const RING_CLASSES: Partial<Record<HighlightPresence, string>> = {
  strong:
    'border border-leaf-400/60 bg-leaf-400/[0.05] shadow-[0_0_6px_rgba(52,211,153,0.22)]',
  moderate: 'border border-leaf-400/35',
  low: 'border border-rose-400/60 bg-rose-400/[0.05] shadow-[0_0_6px_rgba(251,113,133,0.22)]',
  neutral: 'border border-mist-500/30',
};

const PULSE_CLASSES: Partial<Record<HighlightPresence, string>> = {
  strong:
    'border border-leaf-400/70 animate-[halo-pulse_2.4s_ease-out_infinite]',
  low: 'border border-rose-400/70 animate-[halo-pulse_2.4s_ease-out_infinite]',
};

/**
 * Match the note name out of a highlight label, e.g. "Strong Citrus" or
 * "Citrus notes". Trait labels such as "More compact" do not match a swatch
 * key and fall through to the trait glyph map.
 */
function noteFromHighlight(
  label: string
): { kind: 'flavor' | 'effect'; key: string } | null {
  const match =
    /^(?:Strong|Low|No|More|Less) (.+)$/.exec(label) ??
    /^(.+) notes$/.exec(label);
  if (!match) return null;

  const key = match[1].toLowerCase();
  if (key in FLAVOR_SWATCHES) return { kind: 'flavor', key };
  if (key in EFFECT_SWATCHES) return { kind: 'effect', key };
  return null;
}

function groupFor(highlight: FinderHighlight): HighlightGroup | null {
  const note = noteFromHighlight(highlight.label);
  if (note) return note.kind;
  if (highlight.label in TRAIT_HIGHLIGHT_ICONS) return 'trait';
  return null;
}

function HighlightGlyph({ highlight }: { highlight: FinderHighlight }) {
  const note = noteFromHighlight(highlight.label);

  if (note) {
    return note.kind === 'flavor' ? (
      <FlavorIcon flavor={note.key} className="h-3.5 w-3.5" />
    ) : (
      <EffectIcon effect={note.key} className="h-3.5 w-3.5" />
    );
  }

  const TraitIcon = TRAIT_HIGHLIGHT_ICONS[highlight.label];
  if (!TraitIcon) return null;

  return <TraitIcon className="h-3.5 w-3.5" />;
}

/**
 * One highlighted difference: a grey glyph inside a tone ring, with the same
 * ring/pulse/absent treatment shared by the finder list and the profile's
 * similar-strains list.
 */
export function HighlightBadge({
  label,
  presence,
  children,
}: {
  label: string;
  presence: HighlightPresence;
  children: ReactNode;
}) {
  const pulse = PULSE_CLASSES[presence];

  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="relative inline-flex h-5 w-5 shrink-0 items-center justify-center"
    >
      {pulse && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-full ${pulse}`}
        />
      )}
      {presence === 'none' ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 text-rose-400/80"
        >
          <svg viewBox="0 0 28 28" fill="none" className="h-full w-full">
            <circle
              cx="14"
              cy="14"
              r="13.4"
              stroke="currentColor"
              strokeWidth="1.25"
            />
            <path
              d="M4.5 4.5 23.5 23.5"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeLinecap="round"
            />
          </svg>
        </span>
      ) : (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-full ${RING_CLASSES[presence] ?? ''}`}
        />
      )}
      <span
        className={`relative inline-flex items-center justify-center ${
          presence === 'none' ? 'text-mist-600/45' : 'text-mist-600/75'
        }`}
      >
        {children}
      </span>
    </span>
  );
}

export function RowHighlights({ highlights }: RowHighlightsProps) {
  const groups = GROUP_ORDER.map((group) => ({
    group,
    items: highlights
      .map((highlight, index) => ({ highlight, index }))
      .filter(({ highlight }) => groupFor(highlight) === group)
      .map(({ highlight, index }) => {
        const presence = presenceFor(highlight);
        return { highlight, presence, index };
      })
      .sort(
        (a, b) =>
          (PRESENCE_RANK[a.presence] ?? 1) -
            (PRESENCE_RANK[b.presence] ?? 1) || a.index - b.index
      ),
  })).filter(({ items }) => items.length > 0);

  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      {groups.map(({ group, items }, groupIndex) => (
        <Fragment key={group}>
          {groupIndex > 0 && (
            <span
              aria-hidden="true"
              className="h-3 w-px shrink-0 bg-white/10"
            />
          )}
          <span className="inline-flex items-center gap-2">
            {items.map(({ highlight, presence }) => (
              <HighlightBadge
                key={highlight.label}
                label={highlight.label}
                presence={presence}
              >
                <HighlightGlyph highlight={highlight} />
              </HighlightBadge>
            ))}
          </span>
        </Fragment>
      ))}
    </span>
  );
}
