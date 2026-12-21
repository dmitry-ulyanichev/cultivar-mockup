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
  AutoflowerViewIcon,
  BalanceViewIcon,
  DurationViewIcon,
  EaseViewIcon,
  HeightViewIcon,
  ListViewIcon,
  LowOdorViewIcon,
  PhotoperiodViewIcon,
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
  Autoflower: AutoflowerViewIcon,
  Photoperiod: PhotoperiodViewIcon,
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
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      {ordered.map(({ note, index }) => {
        const Icon = NOTE_ICONS[note.label] ?? InfoIcon;
        return (
          <HighlightBadge
            key={`${note.label}-${index}`}
            label={note.label}
            presence={notePresence(note.tone)}
          >
            <Icon className="h-3.5 w-3.5" />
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
                className="flex flex-col justify-between gap-2.5 rounded px-5 py-3.5 transition-colors hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-leaf-400 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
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

                  {candidate.notes.length > 0 && (
                    <div className="mt-2 min-w-0">
                      <SimilarNotes notes={candidate.notes} />
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-baseline justify-between gap-1 sm:flex-col sm:items-end sm:justify-center">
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
