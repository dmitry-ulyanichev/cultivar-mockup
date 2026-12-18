'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useReducedMotion, motion } from 'motion/react';
import type { Criterion } from '@/lib/finder/scoring';
import type { FinderMatchRow, FinderStrainSummary } from '@/lib/finder/types';
import { getRowHighlights } from '@/lib/finder/charts';
import { strainPath } from '@/lib/strain-url';
import {
  ComparisonChartStack,
  CHARTED_TRAITS,
  CHART_TITLES,
  isChartedTrait,
  type ChartedTrait,
} from './charts/comparison-chart-stack';
import { ListViewIcon, TraitViewIcon } from './chart-icons';
import { MatchTileView } from './match-tile-view';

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
  onLoadMore: () => Promise<boolean | void> | void;
  criteria: Criterion[];
  reference: FinderStrainSummary | null;
}

/** Match tiles added per Load more click (keeps the two-column rows even). */
const TILE_PAGE_SIZE = 4;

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

function chartViewLabel(type: ChartedTrait) {
  const label = type === 'duration' ? 'Grow time' : (CHART_TITLES[type] ?? type);
  return label.charAt(0).toLowerCase() + label.slice(1);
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

  const router = useRouter();
  const [expanded, setExpanded] = useState<{ key: string; id: string } | null>(
    null
  );
  const [view, setView] = useState<'list' | ChartedTrait>('list');
  const [tileShown, setTileShown] = useState<{
    key: string;
    count: number;
  } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const rowRefs = useRef<Record<string, HTMLLIElement | null>>({});
  const panelRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const chartedCriteria = criteria.filter(
    (criterion) =>
      isChartedTrait(criterion.type) && criterion.values.length > 0
  );
  const chartedTypes = CHARTED_TRAITS.filter((type) =>
    chartedCriteria.some((criterion) => criterion.type === type)
  );
  const hasChartedCriteria = chartedTypes.length > 0;

  // A chart view is only valid while its trait is still selected. Removing the
  // active trait falls back to the list rather than leaving a dead view state.
  const activeView: 'list' | ChartedTrait =
    view !== 'list' && chartedTypes.includes(view) ? view : 'list';

  // If the trait behind the current chart view is removed, drop that view for
  // good so re-adding the trait later starts from the list rather than jumping
  // back into tiles.
  useEffect(() => {
    if (view !== 'list' && !chartedTypes.includes(view)) setView('list');
  }, [view, chartedTypes]);

  // In tile view the first screen is two rows of two tiles. With a reference,
  // its tile takes the top-right slot, so three match tiles complete the 2×2.
  const defaultTileCount = reference ? 3 : 4;
  const tileCount =
    tileShown?.key === criteriaKey ? tileShown.count : defaultTileCount;
  const visibleTileMatches = matches.slice(0, tileCount);
  const hasMore =
    activeView === 'list' ? matches.length < total : tileCount < total;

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

  const loadMore = async () => {
    if (loading || loadingMore) return;

    if (activeView === 'list') {
      setLoadingMore(true);
      try {
        await onLoadMore();
      } finally {
        setLoadingMore(false);
      }
      return;
    }

    const nextCount = Math.min(total, tileCount + TILE_PAGE_SIZE);
    if (nextCount <= tileCount) return;

    if (matches.length < nextCount) {
      setLoadingMore(true);
      try {
        const ok = await onLoadMore();
        if (ok === false) return;
        setTileShown({ key: criteriaKey, count: nextCount });
      } finally {
        setLoadingMore(false);
      }
      return;
    }

    setTileShown({ key: criteriaKey, count: nextCount });
  };

  const hasInput = criteria.length > 0 || Boolean(reference);

  return (
    // overflow-clip (not hidden) keeps the rounded corners without creating a
    // scroll container, so the sticky chart labels can pin to the viewport.
    <div
      ref={panelRef}
      className="overflow-clip rounded-xl border border-white/[0.08] bg-ink-850"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-white/[0.07] px-4 py-3 sm:px-5">
        <h4 className="font-display text-sm font-semibold text-mist-50 sm:text-base">
          Ranked Matches
        </h4>
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-1.5">
          {matches.length > 0 && chartedTypes.length === 0 && (
            <span className="text-xs text-mist-500">
              {loading ? 'Ranking…' : 'Click a row to view its profile'}
            </span>
          )}
          {chartedTypes.length > 0 && (
            <div
              role="group"
              aria-label="Matches view"
              className="flex shrink-0 items-center gap-0.5"
            >
              <ViewButton
                active={activeView === 'list'}
                label="List view"
                onClick={() => setView('list')}
              >
                <ListViewIcon className="h-4 w-4" />
              </ViewButton>
              {chartedTypes.map((type) => (
                <ViewButton
                  key={type}
                  active={activeView === type}
                  label={`Compare by ${chartViewLabel(type)}`}
                  onClick={() => setView(type)}
                >
                  <TraitViewIcon trait={type} className="h-4 w-4" />
                </ViewButton>
              ))}
            </div>
          )}
        </div>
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
      ) : activeView !== 'list' ? (
        <MatchTileView
          trait={activeView}
          matches={visibleTileMatches}
          reference={reference}
          criteria={criteria}
        />
      ) : (
        <ul className="divide-y divide-white/[0.06]">
          {matches.map((match, index) => {
            const isExpanded = activeId === match.strainId;
            // Without a reference the charts have no Match / Your pick legend,
            // so the row heading is the only place the strain name appears.
            // Pin it while its expanded charts scroll underneath.
            const pinHeading =
              isExpanded && hasChartedCriteria && !reference;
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
              grow: {
                seedType: match.seedType,
                yieldGPlant: match.yieldGPlant,
                heightCm: match.heightCm,
              },
              referenceGrow: reference
                ? {
                    seedType: reference.seedType,
                    yieldGPlant: reference.yieldGPlant,
                    heightCm: reference.heightCm,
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
                <div
                  className={`flex items-center justify-between gap-3 px-4 py-3 sm:px-5 ${
                    pinHeading
                      ? 'sticky top-0 z-20 bg-[#172125] shadow-[0_10px_18px_-14px_rgba(0,0,0,0.9)]'
                      : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!hasChartedCriteria) {
                        router.push(strainPath(match.breederSlug, match.slug));
                        return;
                      }
                      selectRow(match.strainId, isExpanded);
                    }}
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
                    href={strainPath(match.breederSlug, match.slug)}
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
            Showing{' '}
            {activeView === 'list'
              ? matches.length
              : visibleTileMatches.length}{' '}
            of {total}.
          </span>
          <button
            type="button"
            onClick={() => void loadMore()}
            disabled={loading || loadingMore}
            className="rounded text-xs font-medium text-leaf-300 underline-offset-2 transition-colors hover:text-leaf-300/80 hover:underline disabled:opacity-50"
          >
            {loading || loadingMore ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}
    </div>
  );
}
