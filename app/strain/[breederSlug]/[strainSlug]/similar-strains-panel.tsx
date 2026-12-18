'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Criterion } from '@/lib/finder/scoring';
import type {
  FinderMatchRow,
  FinderStrainSummary,
} from '@/lib/finder/types';
import type { SimilarStrain } from '@/lib/strain-similar';
import { getBalanceLabel } from '@/lib/strain-display';
import { strainPath } from '@/lib/strain-url';
import { ListViewIcon, TraitViewIcon } from '@/app/finder/chart-icons';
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

function noteClass(tone: SimilarStrain['notes'][number]['tone']): string {
  switch (tone) {
    case 'positive':
      return 'text-leaf-300';
    case 'negative':
      return 'text-rose-300/90';
    case 'neutral':
      return 'text-mist-500';
  }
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
                  <span className="text-sm font-semibold text-mist-50">
                    {candidate.name}
                  </span>
                  <p className="mt-0.5 text-xs text-mist-500">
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
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      {candidate.notes.map((note, index) => (
                        <span
                          key={`${candidate.id}-${note.label}-${index}`}
                          className="inline-flex items-center gap-2"
                        >
                          {index > 0 && (
                            <span
                              aria-hidden="true"
                              className="select-none text-mist-600"
                            >
                              ·
                            </span>
                          )}
                          <span
                            className={`font-medium ${noteClass(note.tone)}`}
                          >
                            {note.label}
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-baseline justify-between gap-1 sm:flex-col sm:items-end sm:justify-center">
                  <span className="font-mono text-sm font-semibold tabular-nums text-leaf-300">
                    {candidate.matchPercent}% match
                  </span>
                  <span className="text-xs text-mist-600">View profile</span>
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
