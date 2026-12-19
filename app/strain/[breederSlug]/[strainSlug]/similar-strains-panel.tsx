'use client';

import { useEffect, useState, type ComponentType } from 'react';
import Link from 'next/link';
import type { Criterion } from '@/lib/finder/scoring';
import type {
  FinderMatchRow,
  FinderStrainSummary,
} from '@/lib/finder/types';
import type {
  SimilarStrain,
  SimilarStrainNote,
} from '@/lib/strain-similar';
import { getBalanceLabel } from '@/lib/strain-display';
import { strainPath } from '@/lib/strain-url';
import {
  BalanceViewIcon,
  DurationViewIcon,
  EaseViewIcon,
  HeightViewIcon,
  ListViewIcon,
  LowOdorViewIcon,
  TraitViewIcon,
  YieldViewIcon,
} from '@/app/finder/chart-icons';
import {
  HighlightBadge,
  type HighlightPresence,
} from '@/app/finder/row-highlights';
import { MatchTileView } from '@/app/finder/match-tile-view';
import {
  CHARTED_TRAITS,
  CHART_TITLES,
  type ChartedTrait,
} from '@/app/finder/charts/comparison-chart-stack';

/**
 * Similar strains list with the same list / chart-by-chart switcher used by
 * the finder's Ranked Matches panel. Choosing a chart icon swaps the list for
 * comparison tiles with the profile's strain as the reference; the list view
 * keeps the semantic notes and profile links.
 */

interface Props {
  strainName: string;
  similar: SimilarStrain[];
  reference: FinderStrainSummary;
}

const EMPTY_CRITERIA: Criterion[] = [];

function StarIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9L12 2.5Z" />
    </svg>
  );
}

function EyeIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M2.8 12S6.2 5.8 12 5.8 21.2 12 21.2 12 17.8 18.2 12 18.2 2.8 12 2.8 12Z" />
      <circle cx="12" cy="12" r="2.6" />
    </svg>
  );
}

function SeedIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M16.7 3.9c3.1 3.1 2.4 8.4-1.6 11-3.4 2.2-6.9 1.7-8.3 1.2-.5-1.4-1-4.9 1.2-8.3 2.6-4 7.9-4.7 11-3.9Z" />
      <path d="M4.5 19.5c2.7-4.4 6.2-7.6 10.8-9.6" />
    </svg>
  );
}

function SunIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7" />
    </svg>
  );
}

function InfoIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5.5" />
      <circle cx="12" cy="7.8" r=".8" fill="currentColor" stroke="none" />
    </svg>
  );
}

const NOTE_ICONS: Record<string, ComponentType<{ className?: string }>> = {
  'More Sativa-like': BalanceViewIcon,
  'More Indica-like': BalanceViewIcon,
  Autoflower: SeedIcon,
  Photoperiod: SunIcon,
  'Higher-Rated': StarIcon,
  'More Popular': EyeIcon,
  'Shorter Cycle': DurationViewIcon,
  'Longer Cycle': DurationViewIcon,
  'Lower Odor': LowOdorViewIcon,
  'Stronger Odor': LowOdorViewIcon,
  'Easier to Grow': EaseViewIcon,
  'Higher Yield': YieldViewIcon,
  'Lower Yield': YieldViewIcon,
  'Taller Plants': HeightViewIcon,
};

const NOTE_TONE_RANK: Record<SimilarStrainNote['tone'], number> = {
  positive: 0,
  neutral: 1,
  negative: 2,
};

function notePresence(tone: SimilarStrainNote['tone']): HighlightPresence {
  if (tone === 'positive') return 'strong';
  if (tone === 'negative') return 'low';
  return 'neutral';
}

function SimilarNotes({ notes }: { notes: SimilarStrainNote[] }) {
  const ordered = notes
    .map((note, index) => ({ note, index }))
    .sort(
      (a, b) =>
        NOTE_TONE_RANK[a.note.tone] - NOTE_TONE_RANK[b.note.tone] ||
        a.index - b.index
    );

  return (
    <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
      {ordered.map(({ note, index }) => {
        const Icon = NOTE_ICONS[note.label] ?? InfoIcon;
        return (
          <HighlightBadge
            key={`${note.label}-${index}`}
            label={note.label}
            presence={notePresence(note.tone)}
          >
            <Icon className="h-5 w-5" />
          </HighlightBadge>
        );
      })}
    </span>
  );
}

function chartViewLabel(type: ChartedTrait) {
  const label = type === 'duration' ? 'Grow time' : (CHART_TITLES[type] ?? type);
  return label.charAt(0).toLowerCase() + label.slice(1);
}

function ViewButton({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={label}
      title={label}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
        active
          ? 'border-leaf-400/60 bg-leaf-400/15 text-leaf-300'
          : 'border-transparent text-mist-500 hover:bg-white/[0.06] hover:text-mist-50'
      }`}
    >
      {children}
    </button>
  );
}

export function SimilarStrainsPanel({
  strainName,
  similar,
  reference,
}: Props) {
  const [view, setView] = useState<'list' | ChartedTrait>('list');

  useEffect(() => {
    setView('list');
  }, [reference.id]);

  const matches: FinderMatchRow[] = similar.map((candidate) => ({
    ...candidate.summary,
    strainId: candidate.id,
    rating: candidate.rating,
    matchPercent: candidate.matchPercent,
    traitScores: {},
  }));

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-white/[0.07] px-5 py-4">
        <h2 className="font-display text-lg font-semibold text-mist-50">
          Strains Similar to {strainName}
        </h2>

        {similar.length > 0 && (
          <div
            role="group"
            aria-label="Similar strains view"
            className="flex shrink-0 flex-wrap items-center justify-end gap-0.5"
          >
            <ViewButton
              active={view === 'list'}
              label="List view"
              onClick={() => setView('list')}
            >
              <ListViewIcon className="h-4 w-4" />
            </ViewButton>
            {CHARTED_TRAITS.map((type) => (
              <ViewButton
                key={type}
                active={view === type}
                label={`Compare by ${chartViewLabel(type)}`}
                onClick={() => setView(type)}
              >
                <TraitViewIcon trait={type} className="h-4 w-4" />
              </ViewButton>
            ))}
          </div>
        )}
      </div>

      {similar.length === 0 ? (
        <p className="px-5 py-4 text-xs text-mist-500">
          No similar strains in the catalog yet.
        </p>
      ) : view === 'list' ? (
        <ul className="divide-y divide-white/[0.06]">
          {similar.map((candidate) => (
            <li key={candidate.id}>
              <Link
                href={strainPath(candidate.breederSlug, candidate.slug)}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 rounded px-5 py-3.5 transition-colors hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-leaf-400 sm:grid-cols-[16rem_minmax(0,1fr)_auto] lg:grid-cols-[19rem_minmax(0,1fr)_auto]"
              >
                <div className="col-start-1 row-start-1 min-w-0">
                  <span className="block truncate text-sm font-semibold text-mist-50">
                    {candidate.name}
                  </span>
                  <p className="mt-1 text-xs leading-relaxed text-mist-500">
                    {candidate.breeder}
                    {candidate.seedType && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>{candidate.seedType}</span>
                      </>
                    )}
                    {candidate.sativaRatio !== null && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>
                          {getBalanceLabel({
                            sativaRatio: candidate.sativaRatio,
                          })}
                        </span>
                      </>
                    )}
                  </p>
                </div>

                {candidate.notes.length > 0 && (
                  <div className="col-span-2 col-start-1 row-start-2 min-w-0 sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:self-center">
                    <SimilarNotes notes={candidate.notes} />
                  </div>
                )}

                <div className="col-start-2 row-start-1 flex shrink-0 items-baseline justify-end gap-1 sm:col-start-3 sm:flex-col sm:items-end sm:justify-center">
                  <span className="whitespace-nowrap font-mono text-sm font-semibold tabular-nums text-leaf-300">
                    {candidate.matchPercent}% match
                  </span>
                  <span className="whitespace-nowrap text-xs text-mist-600">
                    View profile
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <MatchTileView
          trait={view}
          matches={matches}
          reference={reference}
          criteria={EMPTY_CRITERIA}
          referenceLabel="This strain"
        />
      )}
    </>
  );
}
