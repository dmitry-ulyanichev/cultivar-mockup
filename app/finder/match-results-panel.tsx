'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion, motion } from 'motion/react';
import type { Criterion } from '@/lib/finder/scoring';
import type { FinderMatchRow, FinderStrainSummary } from '@/lib/finder/types';
import { getRowHighlights } from '@/lib/finder/charts';
import { ComparisonChartStack, CHARTED_TRAITS } from './charts/comparison-chart-stack';

/**
 * Ranked matches, docked to the right of the finder once there are live
 * results. Ported from the mockup's MatchResultsPanel.
 *
 * The first row is expanded by default once there are traits to chart, so the
 * comparison is visible without a click; any row's chart can be opened, one at
 * a time.
 */

interface Props {
  matches: FinderMatchRow[];
  total: number;
  loading: boolean;
  onLoadMore: () => void;
  criteria: Criterion[];
  reference: FinderStrainSummary | null;
}

function StarIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9L12 2.5z" />
    </svg>
  );
}

function TrendingUpIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M3 17l6-6 4 4 7-7" />
      <path d="M14 8h6v6" />
    </svg>
  );
}

function TrendingDownIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M3 7l6 6 4-4 7 7" />
      <path d="M14 16h6V10" />
    </svg>
  );
}

function ArrowUpRightIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M7 17 17 7M8 7h9v9" />
    </svg>
  );
}

export function MatchResultsPanel({
  matches,
  total,
  loading,
  onLoadMore,
  criteria,
  reference,
}: Props) {
  // The expanded row is scoped to the criteria that produced the list. When the
  // selection changes, the old chart is stale: a different strain may now be the
  // best match, so the top row opens instead of whatever happened to stay.
  const criteriaKey =
    criteria.map((c) => `${c.type}:${c.values.join(',')}`).join('|') +
    `|${reference?.id ?? ''}`;

  const [expanded, setExpanded] = useState<{ key: string; id: string } | null>(
    null
  );
  const rowRefs = useRef<Record<string, HTMLLIElement | null>>({});
  const panelRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const hasMore = matches.length < total;
  const hasChartedCriteria = criteria.some(
    (criterion) =>
      CHARTED_TRAITS.includes(criterion.type) &&
      criterion.values.length > 0
  );

  const explicitId = expanded?.key === criteriaKey ? expanded.id : null;

  // Default to the top match so the charts are present without a click, but
  // respect an explicit collapse for the current selection.
  const activeId =
    explicitId ?? (hasChartedCriteria ? (matches[0]?.strainId ?? null) : null);

  // Whenever the expanded row changes — including the automatic move to a new
  // top match after the criteria change — make sure its title is on screen. A
  // row that is already fully visible is left alone, so this only corrects the
  // case where the user was scrolled far below it.
  const lastActiveId = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (lastActiveId.current === activeId) return;
    lastActiveId.current = activeId;
    if (!activeId) return;

    const row = rowRefs.current[activeId];
    if (!row) return;

    const rowRect = row.getBoundingClientRect();
    if (rowRect.top >= 60 && rowRect.bottom <= window.innerHeight - 76) return;

    window.scrollTo({
      top: Math.max(0, window.scrollY + rowRect.top - 72),
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }, [activeId, prefersReducedMotion, matches]);

  const selectRow = (strainId: string, isExpanded: boolean) => {
    if (isExpanded) {
      setExpanded({ key: criteriaKey, id: '' });
      return;
    }
    // Only re-anchor when a chart was open above; unfolding a row's own chart
    // does not move its title.
    setExpanded({ key: criteriaKey, id: strainId });
  };

  const hasInput = criteria.length > 0 || Boolean(reference);

  return (
    <div
      ref={panelRef}
      className="overflow-hidden rounded-xl border border-white/[0.08] bg-ink-850"
    >
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-3 sm:px-5">
        <h4 className="font-display text-sm font-semibold text-mist-50 sm:text-base">
          Ranked Matches
        </h4>
        {matches.length > 0 && (
          <span className="text-xs text-mist-500">
            {loading
              ? 'Ranking…'
              : hasChartedCriteria
                ? 'Click a strain to compare'
                : 'Click a row to inspect profile'}
          </span>
        )}
      </div>

      {matches.length === 0 ? (
        <div className="px-4 py-8 text-center sm:px-5">
          <p className="text-sm text-mist-400">
            {!hasInput
              ? 'No matches yet.'
              : loading
                ? 'Ranking…'
                : 'No strains match these traits yet.'}
          </p>
          <p className="mt-1 text-xs text-mist-600">
            {!hasInput
              ? 'Select a strain or a trait to see matches.'
              : loading
                ? 'Scoring the catalog.'
                : 'Try removing a trait, or pick different ones.'}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-white/[0.06]">
          {matches.map((match, index) => {
            const isExpanded = activeId === match.strainId;
            const rowHighlights = getRowHighlights({
              traits: match.traits ?? {},
              criteria,
              referenceTraits: reference?.traits,
              ease: match.ease ?? null,
              referenceEase: reference?.ease ?? null,
              speed: {
                seedType: match.seedType,
                durationWeeks: match.durationWeeks,
              },
              referenceSpeed: reference
                ? {
                    seedType: reference.seedType,
                    durationWeeks: reference.durationWeeks,
                  }
                : null,
            });

            return (
              <li
                key={match.strainId}
                ref={(element) => {
                  rowRefs.current[match.strainId] = element;
                }}
                className={isExpanded ? 'bg-leaf-400/[0.04]' : undefined}
              >
                <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                  <button
                    type="button"
                    onClick={() => selectRow(match.strainId, isExpanded)}
                    aria-expanded={hasChartedCriteria ? isExpanded : undefined}
                    className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded text-left"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="w-5 shrink-0 pt-0.5 font-mono text-xs tabular-nums text-mist-600">
                        #{index + 1}
                      </span>
                      <div className="min-w-0">
                        <span
                          className={`block truncate text-sm font-semibold ${
                            isExpanded ? 'text-leaf-300' : 'text-mist-50'
                          }`}
                        >
                          {match.name}
                        </span>
                        <div className="mt-0.5 flex min-w-0 items-center gap-2.5 text-xs text-mist-500">
                          <span className="truncate">{match.breeder}</span>
                          {match.rating !== null && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 font-mono tabular-nums text-mist-300">
                              <StarIcon className="h-3 w-3 shrink-0 -translate-y-px text-amber-400" />
                              {match.rating.toFixed(1)}/5
                            </span>
                          )}
                        </div>

                        {/* How this strain differs, from the mockup's row
                            highlights. Hidden while expanded, where the charts
                            show the same information in detail. */}
                        {!isExpanded && rowHighlights.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                            {rowHighlights.map((highlight, highlightIndex) => (
                              <span
                                key={highlight.label}
                                className="inline-flex items-center gap-1"
                              >
                                {highlightIndex > 0 && (
                                  <span
                                    aria-hidden="true"
                                    className="select-none text-mist-600"
                                  >
                                    ·
                                  </span>
                                )}
                                <span
                                  className={`inline-flex items-center gap-1 whitespace-nowrap font-medium ${
                                    highlight.tone === 'positive'
                                      ? 'text-leaf-300'
                                      : 'text-rose-300/90'
                                  }`}
                                >
                                  {highlight.tone === 'positive' ? (
                                    <TrendingUpIcon className="h-3 w-3 shrink-0" />
                                  ) : (
                                    <TrendingDownIcon className="h-3 w-3 shrink-0" />
                                  )}
                                  {highlight.label}
                                </span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <span className="shrink-0 whitespace-nowrap font-mono text-sm font-semibold tabular-nums text-leaf-300">
                      {match.matchPercent}% match
                    </span>
                  </button>

                  <a
                    href={`/strain/${match.legacyId}`}
                    aria-label={`View full profile for ${match.name}`}
                    title="Full strain profile"
                    className="flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-lg text-mist-500 transition-colors hover:bg-white/[0.06] hover:text-mist-50"
                  >
                    <ArrowUpRightIcon className="h-4 w-4" />
                  </a>
                </div>

                {isExpanded && hasChartedCriteria && (
                  <div className="border-t border-white/[0.05] bg-ink-950/65 px-4 pb-5 pt-3 sm:px-5">
                    <ComparisonChartStack
                      matched={match}
                      reference={reference}
                      criteria={criteria}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {hasMore && (
        <div className="flex items-center gap-2 border-t border-white/[0.07] px-4 py-3 sm:px-5">
          <span className="font-mono text-xs tabular-nums text-mist-500">
            Showing {matches.length} of {total}.
          </span>
          <button
            type="button"
            onClick={onLoadMore}
            disabled={loading}
            className="rounded text-xs font-medium text-leaf-300 underline-offset-2 transition-colors hover:text-leaf-300/80 hover:underline disabled:opacity-50"
          >
            {loading ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}
    </div>
  );
}
