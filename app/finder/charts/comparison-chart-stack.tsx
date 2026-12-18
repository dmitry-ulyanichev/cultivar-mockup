'use client';

import { FINDER_OPTIONS } from '@/lib/finder/options';
import type { Criterion, TraitType } from '@/lib/finder/scoring';
import { getEffectRadarScaleMaxs } from '@/lib/finder/charts';
import type { FinderStrainSummary } from '@/lib/finder/types';
import { EffectsRadarChart } from './effects-radar-chart';
import { FlavorPieComparison } from './flavor-pie-chart';
import { BalanceRidgeChart } from './balance-ridge-chart';
import { EaseStackedBar } from './ease-stacked-bar';
import { DurationRidgeChart, durationScaleFor } from './duration-ridge-chart';
import { GrowMetricRidgeChart, metricScaleFor } from './grow-metric-ridge-chart';
import { OdorStackedBar } from './odor-stacked-bar';
import { durationMeasure } from '@/lib/finder/duration';

/**
 * Inline comparison charts for the expanded match row.
 *
 * Matching strain on the left, reference strain on the right, side by side on
 * wide screens.
 */

/** Criteria that have a chart today. */
export const CHARTED_TRAITS = [
  'flavor',
  'effects',
  'balance',
  'yield',
  'duration',
  'height',
  'low-odor',
  'ease',
] as const;

export type ChartedTrait = (typeof CHARTED_TRAITS)[number];

export function isChartedTrait(type: TraitType): type is ChartedTrait {
  return (CHARTED_TRAITS as readonly string[]).includes(type);
}

/**
 * Fixed display order, grouped for layout.
 *
 * The order is the product's reading order, not the order the user happened to
 * pick the traits. Groups only affect layout: within a group the charts sit
 * side by side when there is no reference strain.
 */
export const CHART_GROUPS: ReadonlyArray<ReadonlyArray<TraitType>> = [
  ['flavor', 'effects'],
  ['balance', 'yield', 'duration', 'height'],
  ['low-odor', 'ease'],
];

/**
 * Chart headings. The pill names are questions ("Fast growing", "Low odor"),
 * while the chart names the quantity it shows. Speed is type-dependent and
 * handled separately below.
 */
export const CHART_TITLES: Record<string, string> = {
  flavor: 'Flavor profile',
  effects: 'Effects',
  balance: 'Effects balance',
  ease: 'Grow difficulty',
  yield: 'Yield per Plant Indoors',
  height: 'Plant Height Indoors',
  'low-odor': 'Odor level',
};

export function durationTitle(seedType: string | null): string {
  if (seedType === 'Autoflower') return 'Seed-to-harvest time';
  if (seedType === 'Photoperiod') return 'Flower time';
  return 'Grow time';
}

/**
 * Side-by-side only where both halves can carry a chart. Stacked below `sm`,
 * where two columns would squeeze each chart to about half a phone's width and
 * shrink its axis labels out of legibility.
 */
const PAIR_GRID_CLASS =
  'grid grid-cols-1 gap-4 sm:grid-cols-2 sm:divide-x sm:divide-white/[0.06]';
const PAIR_RIGHT_COL_CLASS = 'sm:pl-4';

const CHART_WIDTH_CLASS = 'w-full max-w-[460px]';

function SideLabel({
  role,
  strain,
}: {
  role: 'Match' | 'Your pick';
  strain: FinderStrainSummary;
}) {
  return (
    <div className="min-w-0 text-center">
      <span
        className={`block text-[11px] font-semibold ${
          role === 'Match' ? 'text-leaf-300' : 'text-sky-300/90'
        }`}
      >
        {role}
      </span>
      <span
        className="block truncate text-xs text-mist-300"
        title={`${strain.name} (${strain.breederCode})`}
      >
        {strain.name} ({strain.breederCode})
      </span>
    </div>
  );
}

/**
 * One shared Match / Your pick legend for the entire chart stack. It sits in
 * its natural place at the top of the stack, pins to the viewport while the
 * rows scroll underneath, and is pushed back out at the stack's edges. The
 * blurred, darkened band keeps the labels legible over moving chart content
 * instead of colliding with it.
 */
function PairLabels({
  matched,
  reference,
}: {
  matched: FinderStrainSummary;
  reference: FinderStrainSummary;
}) {
  return (
    <div className="sticky top-0 z-20 -mx-4 border-b border-white/[0.06] bg-ink-950/90 px-4 py-2 shadow-[0_10px_18px_-14px_rgba(0,0,0,0.9)] backdrop-blur-md sm:-mx-5 sm:px-5">
      <div className="grid grid-cols-2 items-center gap-3 sm:gap-4 sm:divide-x sm:divide-white/[0.06]">
        <SideLabel role="Match" strain={matched} />
        <div className="min-w-0 sm:pl-4">
          <SideLabel role="Your pick" strain={reference} />
        </div>
      </div>
    </div>
  );
}

interface Props {
  matched: FinderStrainSummary;
  reference: FinderStrainSummary | null;
  criteria: Criterion[];
}

export function ComparisonChartStack({ matched, reference, criteria }: Props) {
  const charted = criteria.filter(
    (criterion) =>
      isChartedTrait(criterion.type) && criterion.values.length > 0
  );

  if (charted.length === 0) {
    return (
      <p className="text-xs text-mist-500">
        Pick flavors, effects, balance, ease, speed, yield, height or odor to see
        how this strain compares{reference ? ' with your pick' : ''}.
      </p>
    );
  }

  // Matches carry traits; a summary without them charts as empty rather than
  // crashing.
  const matchedTraits = matched.traits ?? {};
  const referenceTraits = reference?.traits ?? {};

  // Both dials must share one ceiling or the shapes cannot be compared.
  const scaleMax = reference
    ? getEffectRadarScaleMaxs([matchedTraits, referenceTraits])
    : getEffectRadarScaleMaxs([matchedTraits]);

  // Duration charts only share an axis when both sides use the same clock: a
  // photoperiod's flowering weeks and an autoflower's seed-to-harvest weeks are
  // different measurements, so putting them on one axis would imply a
  // comparability that does not exist. Each keeps its own padded axis instead.
  const sameDurationMeasure =
    !reference || reference.seedType === matched.seedType;

  const durationScale = durationScaleFor(
    sameDurationMeasure
      ? [
          matched.durationWeeks,
          ...(matched.distributions?.durationWeeks ?? []),
          reference?.durationWeeks ?? null,
          ...(reference?.distributions?.durationWeeks ?? []),
        ]
      : [matched.durationWeeks, ...(matched.distributions?.durationWeeks ?? [])]
  );
  const referenceDurationScale = durationScaleFor(
    sameDurationMeasure
      ? [
          matched.durationWeeks,
          ...(matched.distributions?.durationWeeks ?? []),
          reference?.durationWeeks ?? null,
          ...(reference?.distributions?.durationWeeks ?? []),
        ]
      : [
          reference?.durationWeeks ?? null,
          ...(reference?.distributions?.durationWeeks ?? []),
        ]
  );

  // Yield and height are stored in one unit for both seed types, so the pair
  // always shares an axis. The levelling that makes the ranking fair is a
  // scoring device; the charts keep the catalog's own numbers and say so.
  const yieldScale = metricScaleFor([
    matched.yieldGPlant,
    ...(matched.distributions?.yieldGPlant ?? []),
    reference?.yieldGPlant ?? null,
    ...(reference?.distributions?.yieldGPlant ?? []),
  ]);
  const heightScale = metricScaleFor([
    matched.heightCm,
    ...(matched.distributions?.heightCm ?? []),
    reference?.heightCm ?? null,
    ...(reference?.distributions?.heightCm ?? []),
  ]);

  const byType = new Map(charted.map((criterion) => [criterion.type, criterion]));
  const groups = CHART_GROUPS.map((types) =>
    types.flatMap((type) => {
      const criterion = byType.get(type);
      return criterion ? [criterion] : [];
    })
  ).filter((group) => group.length > 0);

  const headingFor = (criterion: Criterion) =>
    criterion.type === 'duration'
      ? durationTitle(matched.seedType)
      : CHART_TITLES[criterion.type] ?? FINDER_OPTIONS[criterion.type].label;

  const durationTypesDiffer = (criterion: Criterion) =>
    criterion.type === 'duration' &&
    Boolean(reference) &&
    reference!.seedType !== matched.seedType;

  const renderChart = (criterion: Criterion) => {
    switch (criterion.type) {
      case 'flavor':
        return (
          <FlavorPieComparison
            matchedName={matched.name}
            matchedTraits={matchedTraits}
            referenceName={reference?.name}
            referenceTraits={reference ? referenceTraits : undefined}
            highlightedFlavors={criterion.values}
          />
        );

      case 'effects':
        return (
          <div className={reference ? PAIR_GRID_CLASS : 'flex flex-col'}>
            <div className="flex flex-col items-center">
              <EffectsRadarChart
                strainName={matched.name}
                traits={matchedTraits}
                highlightedEffects={criterion.values}
                compact={Boolean(reference)}
                scaleMax={scaleMax}
                minimal
              />
            </div>

            {reference && (
              <div
                className={`flex flex-col items-center ${PAIR_RIGHT_COL_CLASS}`}
              >
                <EffectsRadarChart
                  strainName={reference.name}
                  traits={referenceTraits}
                  highlightedEffects={criterion.values}
                  compact
                  scaleMax={scaleMax}
                  minimal
                />
              </div>
            )}
          </div>
        );

      case 'balance':
        return (
          <div className={reference ? PAIR_GRID_CLASS : 'flex flex-col'}>
            <div className="flex flex-col justify-center gap-2">
              <BalanceRidgeChart
                sativaRatio={matched.sativaRatio ?? 50}
                samples={matched.distributions?.sativaPercent}
              />
            </div>

            {reference && (
              <div
                className={`flex flex-col justify-center gap-2 ${PAIR_RIGHT_COL_CLASS}`}
              >
                <BalanceRidgeChart
                  sativaRatio={reference.sativaRatio ?? 50}
                  samples={reference.distributions?.sativaPercent}
                />
              </div>
            )}
          </div>
        );

      case 'ease':
        return (
          <div className={reference ? PAIR_GRID_CLASS : 'flex flex-col'}>
            <div className="flex flex-col justify-center gap-2">
              <EaseStackedBar ease={matched.ease ?? null} />
            </div>

            {reference && (
              <div
                className={`flex flex-col justify-center gap-2 ${PAIR_RIGHT_COL_CLASS}`}
              >
                <EaseStackedBar ease={reference.ease ?? null} />
              </div>
            )}
          </div>
        );

      case 'duration': {
        const mixed = durationTypesDiffer(criterion);
        return (
          <div className={reference ? PAIR_GRID_CLASS : 'flex flex-col'}>
            <div className="flex flex-col justify-center gap-2">
              {mixed && (
                <h5 className="text-[11px] font-medium uppercase tracking-wider text-mist-600">
                  {durationTitle(matched.seedType)}
                </h5>
              )}
              <DurationRidgeChart
                durationWeeks={matched.durationWeeks}
                samples={matched.distributions?.durationWeeks}
                measure={durationMeasure(matched.seedType)}
                accentColor="#34D399"
                scale={durationScale}
              />
            </div>

            {reference && (
              <div
                className={`flex flex-col justify-center gap-2 ${PAIR_RIGHT_COL_CLASS}`}
              >
                {mixed && (
                  <h5 className="text-[11px] font-medium uppercase tracking-wider text-mist-600">
                    {durationTitle(reference.seedType)}
                  </h5>
                )}
                <DurationRidgeChart
                  durationWeeks={reference.durationWeeks}
                  samples={reference.distributions?.durationWeeks}
                  measure={durationMeasure(reference.seedType)}
                  accentColor="#60A5FA"
                  scale={referenceDurationScale}
                />
              </div>
            )}
          </div>
        );
      }

      case 'yield':
        return (
          <div className={reference ? PAIR_GRID_CLASS : 'flex flex-col'}>
            <div className="flex flex-col justify-center gap-2">
              <GrowMetricRidgeChart
                value={matched.yieldGPlant}
                samples={matched.distributions?.yieldGPlant}
                unit="g/plant"
                label="Yield per Plant Indoors"
                accentColor="#34D399"
                scale={yieldScale}
                higherIsBetter
              />
            </div>

            {reference && (
              <div
                className={`flex flex-col justify-center gap-2 ${PAIR_RIGHT_COL_CLASS}`}
              >
                <GrowMetricRidgeChart
                  value={reference.yieldGPlant}
                  samples={reference.distributions?.yieldGPlant}
                  unit="g/plant"
                  label="Yield per Plant Indoors"
                  accentColor="#60A5FA"
                  scale={yieldScale}
                  higherIsBetter
                />
              </div>
            )}
          </div>
        );

      case 'height':
        return (
          <div className={reference ? PAIR_GRID_CLASS : 'flex flex-col'}>
            <div className="flex flex-col justify-center gap-2">
              <GrowMetricRidgeChart
                value={matched.heightCm}
                samples={matched.distributions?.heightCm}
                unit="cm"
                label="Plant Height Indoors"
                accentColor="#34D399"
                scale={heightScale}
                higherIsBetter={false}
              />
            </div>

            {reference && (
              <div
                className={`flex flex-col justify-center gap-2 ${PAIR_RIGHT_COL_CLASS}`}
              >
                <GrowMetricRidgeChart
                  value={reference.heightCm}
                  samples={reference.distributions?.heightCm}
                  unit="cm"
                  label="Plant Height Indoors"
                  accentColor="#60A5FA"
                  scale={heightScale}
                  higherIsBetter={false}
                />
              </div>
            )}
          </div>
        );

      case 'low-odor':
        return (
          <div className={reference ? PAIR_GRID_CLASS : 'flex flex-col'}>
            <div className="flex flex-col justify-center gap-2">
              <OdorStackedBar odorLevel={matched.odorLevel} />
            </div>

            {reference && (
              <div
                className={`flex flex-col justify-center gap-2 ${PAIR_RIGHT_COL_CLASS}`}
              >
                <OdorStackedBar odorLevel={reference.odorLevel} />
              </div>
            )}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {reference && <PairLabels matched={matched} reference={reference} />}
      {groups.map((group, groupIndex) => (
        <div
          key={group.map((criterion) => criterion.type).join('-')}
          className={groupIndex > 0 ? 'border-t border-white/[0.06] pt-5' : ''}
        >
          {reference ? (
            // With a reference each chart is itself a Match / Your pick pair,
            // so the group stays a vertical list; only the order is fixed.
            <div className="flex flex-col gap-5">
              {group.map((criterion, index) => (
                <div
                  key={criterion.type}
                  className={index > 0 ? 'border-t border-white/[0.06] pt-5' : ''}
                >
                  {!durationTypesDiffer(criterion) && (
                    <h5 className="mb-3 text-[11px] font-medium uppercase tracking-wider text-mist-600">
                      {headingFor(criterion)}
                    </h5>
                  )}
                  {renderChart(criterion)}
                </div>
              ))}
            </div>
          ) : (
            // Without a reference there is room for two charts per row. An odd
            // chart count leaves the last one centered on its own row.
            <div className="grid grid-cols-1 gap-x-6 gap-y-6 sm:grid-cols-2">
              {group.map((criterion, index) => {
                const isOddLast =
                  group.length % 2 === 1 && index === group.length - 1;
                return (
                  <div
                    key={criterion.type}
                    className={isOddLast ? 'sm:col-span-2' : ''}
                  >
                    <div
                      className={`${CHART_WIDTH_CLASS} mx-auto flex flex-col gap-3`}
                    >
                      <h5
                        className={`text-[11px] font-medium uppercase tracking-wider text-mist-600 ${
                          isOddLast ? 'text-center' : ''
                        }`}
                      >
                        {headingFor(criterion)}
                      </h5>
                      {renderChart(criterion)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
