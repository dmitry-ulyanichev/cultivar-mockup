'use client';

import { useEffect, useState } from 'react';
import {
  getChartFlavors,
  getEffectRadarScaleMaxs,
  titleCase,
} from '@/lib/finder/charts';
import type { Criterion } from '@/lib/finder/scoring';
import type { FinderMatchRow, FinderStrainSummary } from '@/lib/finder/types';
import { strainPath } from '@/lib/strain-url';
import type { ChartedTrait } from './charts/comparison-chart-stack';
import { durationScaleFor } from './charts/duration-ridge-chart';
import { getFlavorColor } from './charts/flavor-pie-chart';
import { metricScaleFor } from './charts/grow-metric-ridge-chart';
import {
  TraitTileChart,
  type RidgeScale,
} from './charts/trait-tile-chart';

/**
 * Tile comparison for a single charted trait.
 *
 * Tiles are ordered so a reference strain sits in the top-right slot of the
 * two-column grid: the top match is top-left, the reference is beside it, and
 * the remaining matches flow beneath. Flavor labels are shared in a sticky bar
 * above the grid, where hovering one highlights that slice in every pie.
 */

interface Props {
  trait: ChartedTrait;
  matches: FinderMatchRow[];
  reference: FinderStrainSummary | null;
  criteria: Criterion[];
  /** Reference tile role label; finder defaults to "Your pick". */
  referenceLabel?: string;
  /** Prefix for match tiles; finder defaults to "Match". */
  matchLabel?: string;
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

export function MatchTileView({
  trait,
  matches,
  reference,
  criteria,
  referenceLabel = 'Your pick',
  matchLabel = 'Match',
}: Props) {
  const [hoveredFlavor, setHoveredFlavor] = useState<string | null>(null);

  useEffect(() => {
    setHoveredFlavor(null);
  }, [trait]);

  const criterion = criteria.find((item) => item.type === trait);
  const highlightedValues = criterion?.values ?? [];

  const strains: FinderStrainSummary[] = reference
    ? [...matches, reference]
    : matches;

  // Shared axes across everything on screen, including the reference tile.
  const effectScaleMax = getEffectRadarScaleMaxs(
    strains.map((strain) => strain.traits ?? {})
  );
  const yieldScale: RidgeScale = metricScaleFor(
    strains.flatMap((strain) => [
      strain.yieldGPlant,
      ...(strain.distributions?.yieldGPlant ?? []),
    ])
  );
  const heightScale: RidgeScale = metricScaleFor(
    strains.flatMap((strain) => [
      strain.heightCm,
      ...(strain.distributions?.heightCm ?? []),
    ])
  );

  // Autoflower and photoperiod weeks are different clocks, so share a duration
  // axis only among strains that use the same measurement.
  const durationScales = new Map<string, RidgeScale>();
  for (const strain of strains) {
    const key = strain.seedType ?? '__unknown__';
    if (!durationScales.has(key)) {
      durationScales.set(
        key,
        durationScaleFor(
          strains
            .filter((item) => (item.seedType ?? '__unknown__') === key)
            .flatMap((item) => [
              item.durationWeeks,
              ...(item.distributions?.durationWeeks ?? []),
            ])
        )
      );
    }
  }

  const flavorLegend = (() => {
    if (trait !== 'flavor') return [] as string[];
    const totals = new Map<string, number>();
    let hasOther = false;

    for (const strain of strains) {
      const items = getChartFlavors(
        strain.traits ?? {},
        highlightedValues,
        3
      );
      for (const item of items) {
        if (item.isOther) hasOther = true;
        else
          totals.set(
            item.flavor,
            (totals.get(item.flavor) ?? 0) + item.exactPercent
          );
      }
    }

    const ordered = [...totals.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([flavor]) => flavor);
    if (hasOther) ordered.push('other');
    return ordered;
  })();

  const activeHoveredFlavor = trait === 'flavor' ? hoveredFlavor : null;
  const hasFlavorHighlight = highlightedValues.length > 0;

  const tiles: Array<{
    key: string;
    strain: FinderStrainSummary;
    isReference: boolean;
    matchPercent: number | null;
  }> = [];

  if (matches[0]) {
    tiles.push({
      key: matches[0].strainId,
      strain: matches[0],
      isReference: false,
      matchPercent: matches[0].matchPercent,
    });
  }
  if (reference) {
    tiles.push({
      key: `reference-${reference.id}`,
      strain: reference,
      isReference: true,
      matchPercent: null,
    });
  }
  for (const match of matches.slice(1)) {
    tiles.push({
      key: match.strainId,
      strain: match,
      isReference: false,
      matchPercent: match.matchPercent,
    });
  }

  return (
    <div>
      {trait === 'flavor' && flavorLegend.length > 0 && (
        <div className="sticky top-0 z-20 border-b border-white/[0.07] bg-ink-950/90 px-4 py-2 shadow-[0_10px_18px_-14px_rgba(0,0,0,0.9)] backdrop-blur-md sm:px-5">
          <ul
            aria-label="Flavor labels"
            className="flex flex-wrap items-center gap-x-3 gap-y-1.5"
          >
            {flavorLegend.map((flavor) => {
              const isHighlighted =
                flavor !== 'other' && highlightedValues.includes(flavor);
              const isHovered = hoveredFlavor === flavor;
              const isDimmed =
                (hoveredFlavor !== null && !isHovered) ||
                (hoveredFlavor === null &&
                  hasFlavorHighlight &&
                  !isHighlighted);

              return (
                <li key={flavor}>
                  <button
                    type="button"
                    onMouseEnter={() => setHoveredFlavor(flavor)}
                    onMouseLeave={() => setHoveredFlavor(null)}
                    onFocus={() => setHoveredFlavor(flavor)}
                    onBlur={() => setHoveredFlavor(null)}
                    onClick={() =>
                      setHoveredFlavor((current) =>
                        current === flavor ? null : flavor
                      )
                    }
                    className={`flex items-center gap-1.5 rounded px-0.5 py-0.5 text-left transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-leaf-400 ${
                      isDimmed ? 'opacity-40' : 'opacity-100'
                    }`}
                  >
                    <span
                      className="h-2.5 w-3.5 shrink-0 rounded-[2px]"
                      style={{
                        backgroundColor: getFlavorColor(flavor),
                        boxShadow:
                          isHighlighted || isHovered
                            ? '0 0 0 1.5px #F3F5F8'
                            : undefined,
                      }}
                    />
                    <span
                      className={`whitespace-nowrap text-[11px] ${
                        isHighlighted || isHovered
                          ? 'font-semibold text-mist-50'
                          : flavor === 'other'
                            ? 'text-mist-500'
                            : 'text-mist-300'
                      }`}
                    >
                      {flavor === 'other' ? 'Other' : titleCase(flavor)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5 p-4 sm:gap-3.5 sm:p-5">
        {tiles.map((tile) => {
          const roleLabel = tile.isReference
            ? referenceLabel
            : `${matchLabel} (${tile.matchPercent}%)`;

          return (
            <article
              key={tile.key}
              className={`flex min-w-0 flex-col gap-2.5 rounded-lg border p-2.5 sm:p-3 ${
                tile.isReference
                  ? 'border-sky-400/25 bg-sky-400/[0.035]'
                  : 'border-white/[0.07] bg-ink-900/55'
              }`}
            >
              <a
                href={strainPath(tile.strain.breederSlug, tile.strain.slug)}
                title="Full strain profile"
                className="group flex min-w-0 items-start justify-between gap-2 rounded"
              >
                <span className="min-w-0">
                  <span
                    className={`block text-[11px] font-semibold leading-none ${
                      tile.isReference
                        ? 'text-sky-300/90'
                        : 'text-leaf-300'
                    }`}
                  >
                    {roleLabel}
                  </span>
                  <span
                    className="mt-1.5 block truncate text-sm font-semibold text-mist-50 transition-colors group-hover:text-leaf-300"
                    title={tile.strain.name}
                  >
                    {tile.strain.name}
                  </span>
                </span>
                <ArrowUpRightIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mist-500 transition-colors group-hover:text-mist-50" />
              </a>

              <div className="min-w-0 flex-1">
                <TraitTileChart
                  trait={trait}
                  strain={tile.strain}
                  isReference={tile.isReference}
                  highlightedValues={highlightedValues}
                  effectScaleMax={effectScaleMax}
                  yieldScale={yieldScale}
                  heightScale={heightScale}
                  durationScale={
                    durationScales.get(
                      tile.strain.seedType ?? '__unknown__'
                    ) ?? durationScaleFor([])
                  }
                  hoveredFlavor={activeHoveredFlavor}
                  onHoverFlavor={setHoveredFlavor}
                />
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
