'use client';

import { FINDER_OPTIONS } from '@/lib/finder/options';
import type { Criterion } from '@/lib/finder/scoring';
import { getEffectRadarScaleMaxs } from '@/lib/finder/charts';
import type { FinderStrainSummary } from '@/lib/finder/types';
import { EffectsRadarChart } from './effects-radar-chart';
import { FlavorPieComparison } from './flavor-pie-chart';
import { BalanceRidgeChart } from './balance-ridge-chart';
import { EaseStackedBar } from './ease-stacked-bar';
import { DurationRidgeChart, DurationRangeLegend, durationScaleFor } from './duration-ridge-chart';
import { durationMeasure } from '@/lib/finder/duration';

/**
 * Inline comparison charts for the expanded match row.
 *
 * Matching strain on the left, reference strain on the right, side by side on
 * wide screens.
 */

/** Criteria that have a chart today. */
export const CHARTED_TRAITS = ['flavor', 'effects', 'balance', 'ease', 'duration'];

/**
 * Side-by-side only where both halves can carry a chart. Stacked below `sm`,
 * where two columns would squeeze each chart to about half a phone's width and
 * shrink its axis labels out of legibility.
 */
const PAIR_GRID_CLASS =
  'grid grid-cols-1 gap-4 sm:grid-cols-2 sm:divide-x sm:divide-white/[0.06]';
const PAIR_RIGHT_COL_CLASS = 'sm:pl-4';

function SideLabel({
  role,
  strain,
}: {
  role: 'Match' | 'Your pick';
  strain: FinderStrainSummary;
}) {
  return (
    <div className="mb-2 text-center">
      <span
        className={`block text-[11px] font-semibold ${
          role === 'Match' ? 'text-leaf-300' : 'text-sky-300/90'
        }`}
      >
        {role}
      </span>
      <span className="block truncate text-xs text-mist-300">
        {strain.name} ({strain.breederCode})
      </span>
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
      CHARTED_TRAITS.includes(criterion.type) && criterion.values.length > 0
  );

  if (charted.length === 0) {
    return (
      <p className="text-xs text-mist-500">
        Pick flavors, effects, balance, ease or speed to see how this strain
        compares{reference ? ' with your pick' : ''}.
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
      ? [matched.durationWeeks, reference?.durationWeeks ?? null]
      : [matched.durationWeeks]
  );
  const referenceDurationScale = durationScaleFor(
    sameDurationMeasure
      ? [matched.durationWeeks, reference?.durationWeeks ?? null]
      : [reference?.durationWeeks ?? null]
  );

  return (
    <div className="flex flex-col gap-5">
      {charted.map((criterion, index) => (
        <div
          key={criterion.type}
          className={index > 0 ? 'border-t border-white/[0.06] pt-5' : ''}
        >
          <h5 className="mb-3 text-[11px] font-medium uppercase tracking-wider text-mist-600">
            {FINDER_OPTIONS[criterion.type].label}
          </h5>

          {criterion.type === 'flavor' && (
            <FlavorPieComparison
              matchedName={matched.name}
              matchedTraits={matchedTraits}
              referenceName={reference?.name}
              referenceTraits={reference ? referenceTraits : undefined}
              highlightedFlavors={criterion.values}
            />
          )}

          {criterion.type === 'effects' && (
            <div className={reference ? PAIR_GRID_CLASS : 'flex flex-col'}>
              <div className="flex flex-col items-center">
                {reference && <SideLabel role="Match" strain={matched} />}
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
                  <SideLabel role="Your pick" strain={reference} />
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
          )}

          {criterion.type === 'balance' && (
            <div className={reference ? PAIR_GRID_CLASS : 'flex flex-col'}>
              <div className="flex flex-col justify-center gap-2">
                {reference && <SideLabel role="Match" strain={matched} />}
                <BalanceRidgeChart sativaRatio={matched.sativaRatio ?? 50} />
              </div>

              {reference && (
                <div
                  className={`flex flex-col justify-center gap-2 ${PAIR_RIGHT_COL_CLASS}`}
                >
                  <SideLabel role="Your pick" strain={reference} />
                  <BalanceRidgeChart sativaRatio={reference.sativaRatio ?? 50} />
                </div>
              )}
            </div>
          )}
          {criterion.type === 'ease' && (
            <div className={reference ? PAIR_GRID_CLASS : 'flex flex-col'}>
              <div className="flex flex-col justify-center gap-2">
                {reference && <SideLabel role="Match" strain={matched} />}
                <EaseStackedBar ease={matched.ease ?? null} />
              </div>

              {reference && (
                <div
                  className={`flex flex-col justify-center gap-2 ${PAIR_RIGHT_COL_CLASS}`}
                >
                  <SideLabel role="Your pick" strain={reference} />
                  <EaseStackedBar ease={reference.ease ?? null} />
                </div>
              )}
            </div>
          )}

          {criterion.type === 'duration' && (
            <div className="flex flex-col gap-3">
              <div className={reference ? PAIR_GRID_CLASS : 'flex flex-col'}>
                <div className="flex flex-col justify-center gap-2">
                  {reference && <SideLabel role="Match" strain={matched} />}
                  <DurationRidgeChart
                    durationWeeks={matched.durationWeeks}
                    measure={durationMeasure(matched.seedType)}
                    accentColor="#34D399"
                    scale={durationScale}
                  />
                </div>

                {reference && (
                  <div
                    className={`flex flex-col justify-center gap-2 ${PAIR_RIGHT_COL_CLASS}`}
                  >
                    <SideLabel role="Your pick" strain={reference} />
                    <DurationRidgeChart
                      durationWeeks={reference.durationWeeks}
                      measure={durationMeasure(reference.seedType)}
                      accentColor="#60A5FA"
                      scale={referenceDurationScale}
                    />
                  </div>
                )}
              </div>

              <DurationRangeLegend />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
