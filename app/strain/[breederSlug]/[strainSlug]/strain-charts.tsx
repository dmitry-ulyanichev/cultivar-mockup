'use client';

import type { ReactNode } from 'react';
import type { EaseBreakdown, StrainDistributions } from '@/lib/finder/types';
import { durationMeasure } from '@/lib/finder/duration';
import { BalanceRidgeChart } from '@/app/finder/charts/balance-ridge-chart';
import {
  CHART_GROUPS,
  CHART_TITLES,
  durationTitle,
} from '@/app/finder/charts/comparison-chart-stack';
import { DurationRidgeChart, durationScaleFor } from '@/app/finder/charts/duration-ridge-chart';
import { EaseStackedBar } from '@/app/finder/charts/ease-stacked-bar';
import { EffectsRadarChart } from '@/app/finder/charts/effects-radar-chart';
import { FlavorPieComparison } from '@/app/finder/charts/flavor-pie-chart';
import { GrowMetricRidgeChart, metricScaleFor } from '@/app/finder/charts/grow-metric-ridge-chart';
import { OdorStackedBar } from '@/app/finder/charts/odor-stacked-bar';

/**
 * Profile charts for a single strain.
 *
 * The reading order is taken from the finder's `CHART_GROUPS`, so a strain's
 * profile and a finder match stack present the charts in the same sequence:
 * flavor & effects, then balance, yield, duration, height, odor and ease.
 *
 * Layout groups the effects balance under the two profile cards at full width.
 * In Cultivation profile, yield and duration share the first row, plant height
 * sits beside a stacked odor/ease column, and the charts keep their natural
 * 460px cap instead of stretching across the page.
 */

interface StrainChartsProps {
  strainName: string;
  seedType: string | null;
  sativaRatio: number | null;
  odorLevel: string | null;
  durationWeeks: number | null;
  heightCm: number | null;
  yieldGPlant: number | null;
  ease: EaseBreakdown | null;
  traits: Record<string, number>;
  distributions?: StrainDistributions;
  growDataLink?: ReactNode;
}

const CULTIVATION_TRAITS = new Set([
  'balance',
  'yield',
  'duration',
  'height',
  'low-odor',
  'ease',
]);

function ChartHeading({ children }: { children: ReactNode }) {
  return (
    <h3 className="text-[11px] font-medium uppercase tracking-wider text-mist-600">
      {children}
    </h3>
  );
}

export function StrainCharts({
  strainName,
  seedType,
  sativaRatio,
  odorLevel,
  durationWeeks,
  heightCm,
  yieldGPlant,
  ease,
  traits,
  distributions,
  growDataLink,
}: StrainChartsProps) {
  const hasFlavor = Object.entries(traits).some(
    ([key, weight]) => key.startsWith('flavor:') && weight > 0
  );
  const hasEffects = Object.entries(traits).some(
    ([key, weight]) => key.startsWith('effect:') && weight > 0
  );

  const balanceSamples = distributions?.sativaPercent;
  const durationSamples = distributions?.durationWeeks;
  const yieldSamples = distributions?.yieldGPlant;
  const heightSamples = distributions?.heightCm;

  const durationScale = durationScaleFor([
    durationWeeks,
    ...(durationSamples ?? []),
  ]);
  const yieldScale = metricScaleFor([yieldGPlant, ...(yieldSamples ?? [])]);
  const heightScale = metricScaleFor([heightCm, ...(heightSamples ?? [])]);

  const cultivationOrder = CHART_GROUPS.flat().filter(
    (type) => CULTIVATION_TRAITS.has(type) && type !== 'balance'
  );
  const firstRow = cultivationOrder.slice(0, 2);
  const secondRowStart = cultivationOrder.slice(2, 3);
  const stackedColumn = cultivationOrder.slice(3);

  const titleFor = (type: string) =>
    type === 'duration'
      ? durationTitle(seedType)
      : CHART_TITLES[type] ?? type;

  const renderChart = (type: string): ReactNode => {
    switch (type) {
      case 'balance':
        return sativaRatio !== null ? (
          <BalanceRidgeChart
            sativaRatio={sativaRatio}
            samples={balanceSamples}
          />
        ) : (
          <p className="text-xs text-mist-500">
            No balance data for this strain yet.
          </p>
        );

      case 'yield':
        return (
          <GrowMetricRidgeChart
            value={yieldGPlant}
            samples={yieldSamples}
            unit="g/plant"
            label="Yield per Plant Indoors"
            accentColor="#F59E0B"
            scale={yieldScale}
            higherIsBetter
          />
        );

      case 'duration':
        return (
          <DurationRidgeChart
            durationWeeks={durationWeeks}
            samples={durationSamples}
            measure={durationMeasure(seedType)}
            accentColor="#34D399"
            scale={durationScale}
          />
        );

      case 'height':
        return (
          <GrowMetricRidgeChart
            value={heightCm}
            samples={heightSamples}
            unit="cm"
            label="Plant Height Indoors"
            accentColor="#60A5FA"
            scale={heightScale}
            higherIsBetter={false}
          />
        );

      case 'low-odor':
        return <OdorStackedBar odorLevel={odorLevel} />;

      case 'ease':
        return <EaseStackedBar ease={ease} />;

      default:
        return null;
    }
  };

  const renderCultivationCell = (type: string): ReactNode => (
    <div
      key={type}
      className="flex min-w-0 w-full max-w-[460px] flex-col gap-3"
    >
      <ChartHeading>{titleFor(type)}</ChartHeading>
      {renderChart(type)}
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-white/[0.08] bg-ink-900 p-5">
          <h2 className="text-sm font-semibold text-mist-50">Flavor profile</h2>
          <div className="mx-auto w-full max-w-[460px]">
            {hasFlavor ? (
              <FlavorPieComparison
                profile
                matchedName={strainName}
                matchedTraits={traits}
              />
            ) : (
              <p className="py-8 text-center text-xs text-mist-500">
                No flavor data for this strain.
              </p>
            )}
          </div>
        </section>

        <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-white/[0.08] bg-ink-900 p-5">
          {hasEffects ? (
            <EffectsRadarChart
              strainName={strainName}
              traits={traits}
              headerTitle="Effects profile"
            />
          ) : (
            <>
              <h2 className="text-sm font-semibold text-mist-50">
                Effects profile
              </h2>
              <p className="py-8 text-center text-xs text-mist-500">
                No effect data for this strain.
              </p>
            </>
          )}
        </section>

        <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-white/[0.08] bg-ink-900 p-5 sm:p-6 md:col-span-2">
          <h2 className="text-sm font-semibold text-mist-50">
            {CHART_TITLES.balance}
          </h2>
          {sativaRatio !== null ? (
            <>
              <div className="md:hidden">
                <BalanceRidgeChart
                  sativaRatio={sativaRatio}
                  samples={balanceSamples}
                />
              </div>
              <div className="hidden md:block">
                <BalanceRidgeChart
                  sativaRatio={sativaRatio}
                  samples={balanceSamples}
                  wide
                />
              </div>
            </>
          ) : (
            <p className="text-xs text-mist-500">
              No balance data for this strain yet.
            </p>
          )}
        </section>
      </div>

      <section className="flex flex-col gap-6 rounded-xl border border-white/[0.08] bg-ink-900 p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/[0.07] pb-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-mist-50">
              Cultivation profile
            </h2>
            <p className="mt-0.5 text-xs text-mist-500">
              Based on the experiences of amateur growers in real-world settings.
            </p>
          </div>
          {growDataLink}
        </div>

        <div className="grid grid-cols-1 gap-x-6 gap-y-7 md:grid-cols-2">
          {firstRow.map(renderCultivationCell)}
          {secondRowStart.map(renderCultivationCell)}
          {stackedColumn.length > 0 && (
            <div className="flex min-w-0 w-full max-w-[460px] flex-col justify-between gap-7">
              {stackedColumn.map(renderCultivationCell)}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
